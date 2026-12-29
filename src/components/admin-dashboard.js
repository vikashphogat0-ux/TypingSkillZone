(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
const message=$('#admin-dashboard-message');
const setMessage=(text,ok=false)=>{message.textContent=text;message.classList.toggle('success',Boolean(ok));};
const api=async(url)=>{const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Unable to load dashboard data.');return d;};
const formatDate=value=>{if(value===null||value===undefined||value==='')return '—';const raw=String(value).trim();const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(' ','T')+'Z':raw;const timestamp=new Date(normalized).getTime();return Number.isFinite(timestamp)?new Date(timestamp).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';};
async function load(){
 const button=$('#admin-dashboard-refresh');button.disabled=true;setMessage('');
 try{
  const data=await api('/api/admin/dashboard'),counts=data.counts||{};
  const fields={
   '#admin-count-users':counts.users??0,'#admin-count-active-users':counts.active_users??0,
   '#admin-count-pending-users':counts.pending_users??0,'#admin-count-institutes':counts.institutes??0,
   '#admin-count-exams':counts.active_examinations??0,'#admin-count-passages':counts.published_passages??0,
   '#admin-count-all-passages':counts.passages??0,'#admin-count-results':counts.results??0
  };
  Object.entries(fields).forEach(([selector,value])=>{$(selector).textContent=String(value);});
  const recent=$('#admin-recent-results');recent.replaceChildren();
  if(!(data.recentResults||[]).length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.className='empty-row';td.textContent='No results have been recorded yet.';tr.append(td);recent.append(tr);}
  else for(const item of data.recentResults){
   const tr=document.createElement('tr');
   [item.student_name,item.examination_code,Number(item.net_wpm||0)+' WPM',Number(item.accuracy||0)+'%',formatDate(item.created_at)].forEach(value=>{const td=document.createElement('td');td.textContent=String(value??'—');tr.append(td);});
   recent.append(tr);
  }
  const activity=$('#admin-recent-activity');activity.replaceChildren();
  if(!(data.activity||[]).length){const p=document.createElement('p');p.className='student-muted';p.textContent='No account registrations yet.';activity.append(p);}
  else for(const item of data.activity){
   const row=document.createElement('div');row.className='admin-activity-item';
   const info=document.createElement('div'),strong=document.createElement('strong'),detail=document.createElement('span');
   strong.textContent=item.label||'Account';detail.textContent=item.detail||'';
   info.append(strong,detail);
   const date=document.createElement('span');date.textContent=formatDate(item.created_at);
   row.append(info,date);activity.append(row);
  }
 }catch(error){setMessage(error.message);$('#admin-recent-results').innerHTML='<tr><td colspan="5" class="empty-row">Unable to load recent results.</td></tr>';}
 finally{button.disabled=false;}
}
if(!token){location.replace('/admin/login?redirect='+encodeURIComponent('/admin'));return;}
$('#admin-dashboard-refresh').addEventListener('click',load);
load();
})();