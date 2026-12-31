import { escapeCsvCell } from './csv-safety.js';
import { filterResultRecords, resultOutcomeLabel } from './results-filtering.js?v=tsz-results-20261229-practice-separation-r2';
(() => {
'use strict';
const $=selector=>document.querySelector(selector);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
let records=[];

const api=async(url)=>{
 const response=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Unable to load results.');
 return data;
};
const dateValue=value=>{
 if(value===null||value===undefined||value==='')return NaN;
 const raw=String(value).trim();
 const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(' ','T')+'Z':raw;
 const timestamp=new Date(normalized).getTime();
 return Number.isFinite(timestamp)?timestamp:NaN;
};
const fmtDate=value=>{
 const timestamp=dateValue(value);
 return Number.isFinite(timestamp)?new Date(timestamp).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
};
const duration=value=>{
 if(nullableNumber(value)===null)return '—';
 const seconds=Math.max(0,Math.floor(Number(value)));
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};
const number=value=>Number.isFinite(Number(value))?Number(value):0;
const nullableNumber=value=>value===null||value===undefined||value===''?null:(Number.isFinite(Number(value))?Number(value):null);
const isVerified=result=>result.historical_integrity==='verified';
const isPracticeOnly=result=>result.practice_only===true
 ||String(result.source||'').toLowerCase()==='practice'
 ||String(result.qualification||'').trim().toLowerCase()==='practice only';

const fmtNumber=value=>{const parsed=nullableNumber(value);return parsed===null?'—':parsed.toLocaleString('en-IN',{maximumFractionDigits:2});};
const qualified=value=>['qualified','pass','passed','true','eligible'].includes(String(value||'').trim().toLowerCase());

async function fetchAllResults(url){
 const results=[];
 let cursor=null;
 for(let page=0;page<1000;page++){
  const pageUrl=new URL(url,location.origin);
  pageUrl.searchParams.set('limit','250');
  if(cursor)pageUrl.searchParams.set('cursor',cursor);
  const data=await api(pageUrl.pathname+pageUrl.search);
  results.push(...(data.results||[]));
  if(!data.hasMore)return results;
  if(!data.nextCursor||data.nextCursor===cursor)throw new Error('Result history pagination returned an invalid cursor.');
  cursor=data.nextCursor;
 }
 throw new Error('Result history is too large to load safely. Narrow the examination filter and try again.');
}

function filtered(){
 return filterResultRecords(records,{
  query:$('#result-search').value,
  status:$('#result-status').value,
  type:$('#result-type').value
 });
}

function makeCell(row,value,className){
 const cell=document.createElement('td');
 if(className)cell.className=className;
 cell.textContent=String(value??'—');
 row.append(cell);
 return cell;
}
function render(){
 const list=filtered();
 const body=$('#result-table');
 body.replaceChildren();
 $('#result-count').textContent=list.length+' of '+records.length+' saved attempts';
 $('#result-total').textContent=records.length.toLocaleString('en-IN');
 const verified=records.filter(isVerified);
 const qualificationVerified=verified.filter(result=>!isPracticeOnly(result));
 $('#result-qualified').textContent=qualificationVerified.filter(result=>result.isQualified).length.toLocaleString('en-IN');
 const speeds=qualificationVerified.map(result=>nullableNumber(result.net_wpm)).filter(value=>value!==null);
 $('#result-best-speed').textContent=speeds.length?Math.max(...speeds).toFixed(2)+' WPM':'—';
 const accuracies=qualificationVerified.map(result=>nullableNumber(result.accuracy)).filter(value=>value!==null);
 $('#result-average-accuracy').textContent=accuracies.length
  ?(accuracies.reduce((sum,value)=>sum+value,0)/accuracies.length).toFixed(1)+'%'
  :'—';
 const knownStrokeValues=verified.map(result=>nullableNumber(result.typed_keystrokes)).filter(value=>value!==null);
 const totalStrokes=knownStrokeValues.reduce((sum,value)=>sum+value,0);
 $('#result-total-keystrokes').textContent=verified.length&&knownStrokeValues.length!==verified.length?'—':totalStrokes.toLocaleString('en-IN');
 $('#result-empty').hidden=records.length>0;

 if(!list.length){
  const tr=document.createElement('tr');
  const td=makeCell(tr,records.length?'No attempts match the current filters.':'No stored results yet.','empty-row');
  td.colSpan=13;
  body.append(tr);
  return;
 }

 list.forEach(result=>{
  const row=document.createElement('tr');
  makeCell(row,fmtDate(result.created_at));
  const examCell=makeCell(row,result.examName+' · '+String(result.examination_code||''));
  examCell.classList.add('result-exam-cell');
  makeCell(row,'Passage '+String(result.passage_number||'—'));
  const hasTranscript=result.typed_text_available!==false;
  makeCell(row,hasTranscript&&nullableNumber(result.typed_keystrokes)!==null?number(result.typed_keystrokes).toLocaleString('en-IN'):'—');
  makeCell(row,hasTranscript&&nullableNumber(result.words_at_keystrokes)!==null?number(result.words_at_keystrokes).toLocaleString('en-IN'):'—');
  const tentative=result.tentative_wpm??result.gross_wpm;
  makeCell(row,tentative===undefined||tentative===null||tentative===''?'—':fmtNumber(tentative)+' WPM');
  makeCell(row,nullableNumber(result.total_errors)===null?'—':number(result.total_errors).toLocaleString('en-IN'));
  const netWpm=nullableNumber(result.net_wpm),accuracy=nullableNumber(result.accuracy);
  makeCell(row,netWpm===null?'—':fmtNumber(netWpm)+' WPM','result-actual-speed');
  makeCell(row,accuracy===null?'—':accuracy.toFixed(1)+'%');
  makeCell(row,result.maximum_marks===null||result.maximum_marks===undefined?'—':fmtNumber(result.marks_obtained)+' / '+fmtNumber(result.maximum_marks));
  makeCell(row,duration(result.time_taken));
  const verifiedAttempt=isVerified(result);
  const outcomeLabel=resultOutcomeLabel(result);
  const outcomeCell=makeCell(row,outcomeLabel);
  if(result.stored_metrics_consistency==='mismatch'){
   outcomeCell.title='Stored result totals differ from the score reconstructed from this attempt. The displayed values use the saved attempt rules and transcript.';
   outcomeCell.setAttribute('aria-label',outcomeLabel+'. Stored metrics mismatch; reconstructed values are displayed.');
  }
  const pill=document.createElement('span');
  pill.className='student-status result-outcome '+(outcomeLabel==='Qualified'?'is-qualified':outcomeLabel==='Not Qualified'?'is-not-qualified':'result-unverified');
  pill.textContent=outcomeLabel;
  outcomeCell.replaceChildren(pill);

  const actionCell=document.createElement('td');
  const link=document.createElement('a');
  link.className='btn btn-primary btn-sm result-view-link';
  link.href='/results/'+encodeURIComponent(result.id);
  link.textContent='View Result';
  link.setAttribute('aria-label','View detailed result for '+result.examName+', passage '+result.passage_number);
  actionCell.append(link);
  row.append(actionCell);
  body.append(row);
 });
}

function csv(){
 const headings=['Date','Exam code','Exam name','Passage number','Total keystrokes','Words at 5 strokes','Tentative WPM','Mistakes','Actual WPM','Accuracy','Marks obtained','Maximum marks','Duration seconds','Outcome','Source'];
 const rows=[headings];
 filtered().forEach(result=>rows.push([
  result.created_at,result.examination_code,result.examName,result.passage_number,
  result.typed_keystrokes,result.words_at_keystrokes,result.tentative_wpm,
  result.total_errors,result.net_wpm,result.accuracy,result.marks_obtained,result.maximum_marks,result.time_taken,
  resultOutcomeLabel(result),result.source
 ]));
 const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(escapeCsvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob);
 const anchor=document.createElement('a');
 anchor.href=url;anchor.download='typingskillzone-results.csv';anchor.hidden=true;
 document.body.append(anchor);
 anchor.click();
 // Keep the attached anchor and object URL alive until mobile download handlers consume them.
 window.setTimeout(() => { anchor.remove(); URL.revokeObjectURL(url); }, 1000);
}

async function init(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent('/results'));return;}
 const params=new URLSearchParams(location.search);
 const requestedProfileId=params.get('profileId')||params.get('examProfileId');
 const profileId=requestedProfileId&&/^\d+$/.test(requestedProfileId)?requestedProfileId:null;
 if(requestedProfileId&&!profileId)throw new Error('Invalid examination profile filter.');
 const resultsUrl=new URL('/api/results',location.origin);
 if(profileId)resultsUrl.searchParams.set('profileId',profileId);
 const allResults=await fetchAllResults(resultsUrl.pathname+resultsUrl.search);
 let names=new Map();
 try{
  const examData=await api('/api/exams');
  names=new Map((examData.exams||[]).map(exam=>[String(exam.code).toUpperCase(),exam.name]));
 }catch{
  // Saved results include exam_name; the catalogue is only a fallback for legacy records.
 }
 records=allResults.map(row=>{
  const examName=row.exam_name||names.get(String(row.examination_code||'').toUpperCase())||String(row.examination_code||'Unknown');
  return {
   ...row,
   examName,
   source:['mock','practice','exam'].includes(String(row.source))?String(row.source):'exam',
   isQualified:qualified(row.qualification)
  };
 }).sort((left,right)=>{const r=dateValue(right.created_at),l=dateValue(left.created_at);if(Number.isNaN(r)&&Number.isNaN(l))return 0;if(Number.isNaN(r))return 1;if(Number.isNaN(l))return -1;return r-l;});
 render();
}
['result-search','result-status','result-type'].forEach(id=>{
 const element=$('#'+id);
 element.addEventListener(id==='result-search'?'input':'change',render);
});
$('#result-export').addEventListener('click',csv);
init().catch(error=>{
 const notice=$('#student-notice');
 notice.hidden=false;notice.dataset.kind='error';notice.textContent=error?.message||'Unable to load results.';
 $('#result-table').innerHTML='<tr><td class="empty-row" colspan="13">Result history is unavailable.</td></tr>';
});
})();
