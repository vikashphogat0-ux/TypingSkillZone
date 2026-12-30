(() => {
'use strict';
const $=selector=>document.querySelector(selector);
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
const message=$('#admin-dashboard-message');
const refresh=$('#admin-dashboard-refresh');
const clearAdminSession=()=>{
 ['tsz_admin_authenticated','tsz_admin_auth_token','tsz_admin_user_name','tsz_admin_user_email'].forEach(key=>{try{localStorage.removeItem(key);}catch{}});
};
const redirectToLogin=()=>{
 clearAdminSession();
 location.replace('/admin/login?redirect='+encodeURIComponent(location.pathname+location.search));
};
const setMessage=(value,ok=false)=>{
 if(!message)return;
 message.textContent=value;
 message.classList.toggle('success',Boolean(ok));
};
const api=async url=>{
 const response=await fetch(url,{cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
 const data=await response.json().catch(()=>({}));
 if(response.status===401){redirectToLogin();throw new Error('Administrator session is no longer valid.');}if(response.status===403)throw new Error(data.error||'You do not have permission to view this dashboard.');
 if(!response.ok)throw new Error(data.error||'Unable to load dashboard data.');
 return data;
};
const formatDate=value=>{
 if(value===null||value===undefined||value==='')return '—';
 const raw=String(value).trim();
 const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(' ','T')+'Z':raw;
 const timestamp=new Date(normalized).getTime();
 return Number.isFinite(timestamp)?new Date(timestamp).toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
};
const showRecentError=()=>{
 const recent=$('#admin-recent-results');
 if(!recent)return;
 recent.replaceChildren();
 const tr=document.createElement('tr'),td=document.createElement('td');
 td.colSpan=5;td.className='empty-row';td.textContent='Unable to load recent results.';
 tr.append(td);recent.append(tr);
};
async function load(){
 
 if(refresh)refresh.disabled=true;setMessage('');
 try{
  const data=await api('/api/admin/dashboard'),counts=data.counts||{};
  const fields={
   '#admin-count-users':counts.users??0,'#admin-count-active-users':counts.active_users??0,
   '#admin-count-pending-users':counts.pending_users??0,'#admin-count-institutes':counts.institutes??0,
   '#admin-count-exams':counts.active_examinations??0,'#admin-count-passages':counts.published_passages??0,
   '#admin-count-all-passages':counts.passages??0,'#admin-count-results':counts.results??0
  };
  Object.entries(fields).forEach(([selector,value])=>{const node=$(selector);if(node)node.textContent=String(value);});
  const recent=$('#admin-recent-results');
  if(recent){
   recent.replaceChildren();
   if(!(data.recentResults||[]).length){
    const tr=document.createElement('tr'),td=document.createElement('td');
    td.colSpan=5;td.className='empty-row';td.textContent='No results have been recorded yet.';tr.append(td);recent.append(tr);
   }else for(const item of data.recentResults){
    const tr=document.createElement('tr');
    [item.student_name,item.examination_code,Number(item.net_wpm||0)+' WPM',Number(item.accuracy||0)+'%',formatDate(item.created_at)].forEach(value=>{const td=document.createElement('td');td.textContent=String(value??'—');tr.append(td);});
    recent.append(tr);
   }
  }
  const activity=$('#admin-recent-activity');
  if(activity){
   activity.replaceChildren();
   if(!(data.activity||[]).length){const p=document.createElement('p');p.className='student-muted';p.textContent='No account registrations yet.';activity.append(p);}
   else for(const item of data.activity){
    const row=document.createElement('div');row.className='admin-activity-item';
    const info=document.createElement('div'),strong=document.createElement('strong'),detail=document.createElement('span');
    strong.textContent=item.label||'Account';detail.textContent=item.detail||'';info.append(strong,detail);
    const date=document.createElement('span');date.textContent=formatDate(item.created_at);
    row.append(info,date);activity.append(row);
   }
  }
 }catch(error){
  const msg=error?.message||'Unable to load dashboard.';if(!/session is no longer valid/i.test(msg))setMessage(msg);
  showRecentError();
 }finally{if(refresh)refresh.disabled=false;}
}
if(!token){redirectToLogin();return;}
refresh?.addEventListener('click',load);
load();
})();
