import { escapeCsvCell } from './csv-safety.js';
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
const fmtDate=value=>{
 const date=new Date(value);
 return Number.isNaN(date.getTime())?'—':date.toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
};
const duration=value=>{
 const seconds=Math.max(0,Math.floor(Number(value)||0));
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};
const number=value=>Number.isFinite(Number(value))?Number(value):0;
const nullableNumber=value=>value===null||value===undefined||value===''?null:(Number.isFinite(Number(value))?Number(value):null);
const isVerified=result=>result.historical_integrity==='verified';

const fmtNumber=value=>number(value).toLocaleString('en-IN',{maximumFractionDigits:2});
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
 const query=$('#result-search').value.trim().toLowerCase();
 const status=$('#result-status').value;
 const type=$('#result-type').value;
 return records.filter(result=>{
  if(status==='qualified'&&!result.isQualified)return false;
  if(status==='not-qualified'&&result.isQualified)return false;
  if(type!=='all'&&result.source!==type)return false;
  const searchable=[result.examName,result.examination_code,result.passage_number,result.passage_title].join(' ').toLowerCase();
  if(query&&!searchable.includes(query))return false;
  return true;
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
 $('#result-qualified').textContent=verified.filter(result=>result.isQualified).length.toLocaleString('en-IN');
 const speeds=verified.map(result=>nullableNumber(result.net_wpm)).filter(value=>value!==null);
 $('#result-best-speed').textContent=(speeds.length?Math.max(...speeds):0).toFixed(2)+' WPM';
 const accuracies=verified.map(result=>nullableNumber(result.accuracy)).filter(value=>value!==null);
 $('#result-average-accuracy').textContent=accuracies.length
  ?(accuracies.reduce((sum,value)=>sum+value,0)/accuracies.length).toFixed(1)+'%'
  :'—';
 const totalStrokes=verified.reduce((sum,result)=>sum+number(result.typed_keystrokes),0);
 $('#result-total-keystrokes').textContent=totalStrokes.toLocaleString('en-IN');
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
  makeCell(row,hasTranscript?number(result.typed_keystrokes).toLocaleString('en-IN'):'—');
  makeCell(row,hasTranscript?number(result.words_at_keystrokes).toLocaleString('en-IN'):'—');
  const tentative=result.tentative_wpm??result.gross_wpm;
  makeCell(row,tentative===undefined?'—':fmtNumber(tentative)+' WPM');
  makeCell(row,number(result.total_errors).toLocaleString('en-IN'));
  const netWpm=nullableNumber(result.net_wpm),accuracy=nullableNumber(result.accuracy);
  makeCell(row,netWpm===null?'—':fmtNumber(netWpm)+' WPM','result-actual-speed');
  makeCell(row,accuracy===null?'—':accuracy.toFixed(1)+'%');
  makeCell(row,result.maximum_marks===null||result.maximum_marks===undefined?'—':fmtNumber(result.marks_obtained)+' / '+fmtNumber(result.maximum_marks));
  makeCell(row,duration(result.time_taken));
  const verifiedAttempt=isVerified(result);
  const outcomeCell=makeCell(row,verifiedAttempt?(result.isQualified?'Qualified':'Not Qualified'):'Historical · unverified');
  const pill=document.createElement('span');
  pill.className='student-status result-outcome '+(verifiedAttempt?(result.isQualified?'is-qualified':'is-not-qualified'):'result-unverified');
  pill.textContent=verifiedAttempt?(result.isQualified?'Qualified':'Not Qualified'):'Historical · unverified';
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
  result.qualification,result.source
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
 }).sort((left,right)=>new Date(right.created_at)-new Date(left.created_at));
 render();
}
['result-search','result-status','result-type'].forEach(id=>{
 const element=$('#'+id);
 element.addEventListener(id==='result-search'?'input':'change',render);
});
$('#result-export').addEventListener('click',csv);
init().catch(error=>{
 const notice=$('#student-notice');
 notice.hidden=false;notice.dataset.kind='error';notice.textContent=error.message;
 $('#result-table').innerHTML='<tr><td class="empty-row" colspan="13">Result history is unavailable.</td></tr>';
});
})();
