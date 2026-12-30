(() => {
'use strict';
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
const body=document.getElementById('audit-table-body');
const summary=document.getElementById('audit-summary');
const message=document.getElementById('audit-message');
const limit=document.getElementById('audit-limit');
const button=document.getElementById('audit-refresh');
function cell(row,value,className=''){
 const td=document.createElement('td');
 if(className){const span=document.createElement('span');span.className=className;span.textContent=String(value??'—');td.append(span);}
 else td.textContent=String(value??'—');
 row.append(td);
}
function date(value){
 const d=new Date(String(value||'').includes('T')?value:String(value||'').replace(' ','T')+'Z');
 return Number.isNaN(d.getTime())?'—':d.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
}
function render(logs){
 body.replaceChildren();
 if(!logs.length){
  const row=document.createElement('tr');cell(row,'No administrative write events recorded yet.');const last=row.firstChild;last.colSpan=5;body.append(row);return;
 }
 for(const log of logs){
  const row=document.createElement('tr');
  cell(row,date(log.created_at));
  cell(row,'User #'+String(log.actor_user_id??'—'));
  cell(row,log.action,'audit-code');
  cell(row,String(log.resource_type||'—')+(log.resource_id?' #'+log.resource_id:''));
  const req=document.createElement('td');
  let auditMetadata={};
  try{const parsed=JSON.parse(log.after_data||'{}');auditMetadata=parsed&&typeof parsed==='object'?parsed:{};}catch{}
  const status=document.createElement('span');status.className='audit-status';status.textContent='HTTP '+String(auditMetadata.status??'—');
  req.append(status);
  const correlation=document.createElement('div');correlation.className='audit-code';correlation.textContent=log.correlation_id||'';
  req.append(correlation);row.append(req);
  body.append(row);
 }
}
async function load(){
 if(!token){location.replace('/admin/login?redirect='+encodeURIComponent('/admin/audit-logs'));return;}
 button.disabled=true;message.textContent='';
 body.innerHTML='<tr><td colspan="5">Loading audit records…</td></tr>';
 try{
  const response=await fetch('/api/admin/audit-logs?limit='+encodeURIComponent(limit.value),{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||(response.status===403?'You do not have permission to view audit records.':response.status===401?'Administrator session expired.':'Unable to load audit records.'));
  const logs=data.logs||[];render(logs);
  summary.textContent=String(logs.length)+' recent administrative event(s)';
 }catch(error){
  summary.textContent='Audit records unavailable';
  message.textContent=(error?.message||'Unable to load audit records.');
  const row=document.createElement('tr');cell(row,(error?.message||'Unable to load audit records.'));row.firstChild.colSpan=5;body.replaceChildren(row);
 }finally{button.disabled=false;}
}
button.addEventListener('click',load);
limit.addEventListener('change',load);
load();
})();
