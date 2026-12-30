(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
let records=[];
const message=text=>{const node=$('#profile-count');if(node)node.textContent=text;};
const clearAdminSession=()=>{['tsz_admin_authenticated','tsz_admin_auth_token','tsz_admin_user_name','tsz_admin_user_email'].forEach(key=>{try{localStorage.removeItem(key);}catch{}});};
const redirectToLogin=()=>{clearAdminSession();location.replace('/admin/login?redirect='+encodeURIComponent(location.pathname+location.search));};
const api=async()=>{const r=await fetch('/api/admin/exam-profiles',{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(r.status===401||r.status===403){redirectToLogin();throw new Error('Administrator session is no longer valid.');}if(!r.ok)throw new Error(d.error||'Unable to load student examination profiles.');return d;};
const date=v=>{if(v===null||v===undefined||v==='')return '—';const raw=String(v).trim();const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(' ','T')+'Z':raw;const timestamp=new Date(normalized).getTime();return Number.isFinite(timestamp)?new Date(timestamp).toLocaleDateString('en-IN'):'—';};
function render(){
 const q=($('#profile-search').value||'').trim().toLowerCase(),status=$('#profile-status').value;
 const list=records.filter(x=>(status==='all'||x.status===status)&&(!q||[x.student_name,x.student_email,x.exam_name,x.exam_code,x.language,x.keyboard].some(v=>String(v||'').toLowerCase().includes(q))));
 message(list.length+' of '+records.length+' profiles');
 $('#profile-total').textContent=records.length;$('#profile-active').textContent=records.filter(x=>x.status==='active').length;
 $('#profile-inactive').textContent=records.filter(x=>x.status!=='active').length;$('#profile-exams').textContent=new Set(records.map(x=>x.exam_id)).size;
 const body=$('#profile-table');body.replaceChildren();
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.className='empty-row';td.textContent=q?'No profiles match this search.':'No student examination profiles have been created yet.';tr.append(td);body.append(tr);return;}
 list.forEach(x=>{
  const tr=document.createElement('tr');
  const student=document.createElement('td'),name=document.createElement('strong'),email=document.createElement('div');name.textContent=x.student_name||'Student';email.className='muted-text';email.textContent=x.student_email||'';student.append(name,email);
  const exam=document.createElement('td'),examName=document.createElement('strong'),code=document.createElement('div');examName.textContent=x.exam_name;code.className='muted-text';code.textContent=x.exam_code;exam.append(examName,code);
  const lang=document.createElement('td');lang.textContent=(x.language||'—')+' / '+(x.keyboard||'—');
  const progress=document.createElement('td');const rawPct=Number(x.progress);const pct=Number.isFinite(rawPct)?Math.max(0,Math.min(100,rawPct)):0;progress.textContent=pct+'%';
  const plan=document.createElement('td');plan.textContent=x.plan||'free';
  const statusCell=document.createElement('td'),pill=document.createElement('span');pill.className='status-pill status-pill--'+(x.status==='active'?'active':'inactive');pill.textContent=x.status;statusCell.append(pill);
  const created=document.createElement('td');created.textContent=date(x.created_at);
  tr.append(student,exam,lang,progress,plan,statusCell,created);body.append(tr);
 });
}
async function load(){const button=$('#profile-refresh');if(button)button.disabled=true;try{const data=await api();records=data.profiles||[];render();}catch(e){message(e?.message||'Unable to load profiles.');const body=$('#profile-table');body.replaceChildren();const row=document.createElement('tr'),cell=document.createElement('td');cell.className='empty-row';cell.colSpan=7;cell.textContent='Unable to load profiles.';row.append(cell);body.append(row);}finally{if(button)button.disabled=false;}}
$('#profile-search').addEventListener('input',render);$('#profile-status').addEventListener('change',render);$('#profile-refresh').addEventListener('click',load);
if(!token){redirectToLogin();return;}load();
})();
