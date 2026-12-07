import { renderTypingAnalysis } from './typing-analysis-view.js';

(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
let records=[];
const api=async(url)=>{const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Unable to load results.');return d;};
const fmtDate=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});};
const duration=v=>{const sec=Math.max(0,Math.floor(Number(v)||0));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');};
const qualified=v=>['qualified','pass','passed','true','eligible'].includes(String(v||'').trim().toLowerCase());
function filtered(){
 const q=$('#result-search').value.trim().toLowerCase(),status=$('#result-status').value,type=$('#result-type').value;
 return records.filter(x=>{
  if(status==='qualified'&&!x.qualified)return false;
  if(status==='not-qualified'&&x.qualified)return false;
  if(type!=='all'&&x.source!==type)return false;
  if(q&&!(x.examName+' '+x.examination_code+' '+x.passage_number).toLowerCase().includes(q))return false;
  return true;
 });
}
function render(){
 const list=filtered(),body=$('#result-table');body.replaceChildren();
 $('#result-count').textContent=list.length+' of '+records.length+' saved attempts';
 $('#result-total').textContent=records.length;
 $('#result-qualified').textContent=records.filter(x=>x.qualified).length;
 const speeds=records.map(x=>Number(x.net_wpm)).filter(x=>Number.isFinite(x));
 $('#result-best-speed').textContent=(speeds.length?Math.max(...speeds):0)+' WPM';
 $('#result-empty').hidden=records.length>0;
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=9;td.className='empty-row';td.textContent=records.length?'No attempts match the current filters.':'No stored results yet.';tr.append(td);body.append(tr);return;}
 list.forEach(result=>{
  const tr=document.createElement('tr');
  const cells=[
   fmtDate(result.created_at),result.examName+' · '+result.examination_code,
   'Passage '+result.passage_number,Number(result.net_wpm||0)+' WPM',
   Number(result.accuracy||0)+'%',String(result.total_errors||0),
   duration(result.time_taken),result.qualified?'Qualified':'Not qualified'
  ];
  cells.forEach((value,index)=>{
   const td=document.createElement('td');td.textContent=String(value??'—');
   if(index===7){const pill=document.createElement('span');pill.className='student-status';pill.textContent=value;td.replaceChildren(pill);}
   tr.append(td);
  });
  const analysisCell=document.createElement('td');
  const analysisButton=document.createElement('button');
  analysisButton.type='button';analysisButton.className='btn btn-secondary btn-sm';
  analysisButton.textContent=result.practice_session_id?'View analysis':'Legacy result';
  analysisButton.disabled=!result.practice_session_id;
  analysisButton.addEventListener('click',()=>openAnalysis(result));
  analysisCell.append(analysisButton);tr.append(analysisCell);
  body.append(tr);
 });
}
async function openAnalysis(result){
 const modal=$('#result-analysis-modal'),root=$('#result-history-analysis');
 modal.hidden=false;modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
 $('#result-analysis-meta').textContent=result.examName+' · Passage '+result.passage_number+' · '+fmtDate(result.created_at);
 root.replaceChildren();
 const loading=document.createElement('p');loading.className='result-analysis-unavailable';loading.textContent='Loading the saved reference and typed transcript…';root.append(loading);
 try{
  const data=await api('/api/results/'+encodeURIComponent(result.id)+'/analysis');
  root.replaceChildren();
  if(!data.analysis||data.typedText===null){
   const note=document.createElement('p');note.className='result-analysis-unavailable';
   note.textContent='This is a historical result recorded before detailed session linking was introduced. Its score is preserved, but the original typed transcript is not available for side-by-side analysis.';
   root.append(note);return;
  }
  renderTypingAnalysis(root,data.analysis,data.referenceText,data.typedText,data.inputMetrics||{});
 }catch(error){
  root.replaceChildren();
  const note=document.createElement('p');note.className='result-analysis-unavailable';note.textContent=error.message||'Unable to load this result analysis.';
  root.append(note);
 }
}
function closeAnalysis(){
 const modal=$('#result-analysis-modal');
 modal.hidden=true;modal.setAttribute('aria-hidden','true');document.body.style.overflow='';
}
function csv(){
 const rows=[['Date','Exam code','Exam name','Passage number','Gross WPM','Net WPM','Accuracy','Errors','Time seconds','Qualification','Source']];
 filtered().forEach(r=>rows.push([r.created_at,r.examination_code,r.examName,r.passage_number,r.gross_wpm,r.net_wpm,r.accuracy,r.total_errors,r.time_taken,r.qualification,r.source]));
 const quote=value=>'"'+String(value??'').replace(/"/g,'""')+'"';
 const blob=new Blob([rows.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'});
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');
 anchor.href=url;anchor.download='typingskillzone-results.csv';anchor.click();URL.revokeObjectURL(url);
}
async function init(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent('/results'));return;}
 const [resultData,examData]=await Promise.all([api('/api/results?limit=250'),api('/api/exams')]);
 const names=new Map((examData.exams||[]).map(e=>[String(e.code).toUpperCase(),e.name]));
 records=(resultData.results||[]).map(row=>({
  ...row,examName:names.get(String(row.examination_code||'').toUpperCase())||String(row.examination_code||'Unknown'),
  source:['mock','practice'].includes(String(row.source))?String(row.source):'practice',qualified:qualified(row.qualification)
 })).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 render();
}
['result-search','result-status','result-type'].forEach(id=>$('#'+id).addEventListener(id==='result-search'?'input':'change',render));
$('#result-export').addEventListener('click',csv);
$('#close-result-analysis').addEventListener('click',closeAnalysis);
$('#result-analysis-modal').addEventListener('click',event=>{if(event.target.id==='result-analysis-modal')closeAnalysis();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('#result-analysis-modal').hidden)closeAnalysis();});
init().catch(error=>{const notice=$('#student-notice');notice.hidden=false;notice.dataset.kind='error';notice.textContent=error.message;$('#result-table').innerHTML='<tr><td class="empty-row" colspan="9">Result history is unavailable.</td></tr>';});
})();