(() => {
'use strict';
const $ = s => document.querySelector(s);
const token = (() => { try { return localStorage.getItem('tsz_admin_auth_token'); } catch { return null; } })();
let records = [];
const message = $('#students-message');
const msg = (text, ok=false) => { message.textContent=text; message.classList.toggle('success',ok); };
const api = async (url, options={}) => {
 const response = await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const data = await response.json().catch(()=>({}));
 if(!response.ok) throw new Error(data.error||'Request failed');
 return data;
};
const date = v => {const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('en-IN');};
function render(){
 const q=($('#student-search').value||'').trim().toLowerCase();
 const list=records.filter(x=>!q||((x.name||'')+' '+(x.email||'')).toLowerCase().includes(q));
 $('#students-count').textContent=list.length+' of '+records.length+' accounts';
 $('#students-total').textContent=records.length;
 $('#students-active').textContent=records.filter(x=>x.status==='active').length;
 $('#students-pending').textContent=records.filter(x=>x.status==='pending').length;
 $('#students-disabled').textContent=records.filter(x=>['suspended','inactive'].includes(x.status)).length;
 const body=$('#students-table-body');body.replaceChildren();
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.className='empty-row';td.textContent=q?'No accounts match this search.':'No student accounts have been registered yet.';tr.append(td);body.append(tr);return;}
 list.forEach(x=>{
  const tr=document.createElement('tr');
  const student=document.createElement('td'),name=document.createElement('strong'),email=document.createElement('div'),role=document.createElement('small');
  name.textContent=x.name||'Unnamed';email.className='muted-text';email.textContent=x.email||'';role.className='muted-text';role.textContent=x.role||'USER';student.append(name,email,role);
  const status=document.createElement('td'),pill=document.createElement('span');pill.className='status-pill status-pill--'+String(x.status||'unknown');pill.textContent=x.status;status.append(pill);
  const profiles=document.createElement('td');profiles.textContent=x.profile_count||0;
  const results=document.createElement('td');results.textContent=x.result_count||0;
  const created=document.createElement('td');created.textContent=date(x.created_at);
  const action=document.createElement('td');
  if(x.role==='USER'&&x.status!=='pending'){
   const select=document.createElement('select');select.setAttribute('aria-label','Change account status for '+x.name);
   ['active','suspended','inactive'].forEach(s=>select.add(new Option(s[0].toUpperCase()+s.slice(1),s)));
   select.value=['active','suspended','inactive'].includes(x.status)?x.status:'active';
   select.addEventListener('change',async()=>{select.disabled=true;try{await api('/api/admin/students/'+encodeURIComponent(x.id),{method:'PATCH',body:JSON.stringify({status:select.value})});msg('Account status updated.',true);await load();}catch(e){msg(e?.message||'Unable to update student.');select.value=x.status;select.disabled=false;}});
   action.append(select);
  }else{const note=document.createElement('span');note.className='muted-text';note.textContent=['ADMIN','SUPER_ADMIN'].includes(x.role)?'Admin account':['EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER'].includes(x.role)?'Staff account':'Awaiting email verification';action.append(note);}
  tr.append(student,status,profiles,results,created,action);body.append(tr);
 });
}
async function load(){ $('#students-refresh').disabled=true;msg('');try{const d=await api('/api/admin/students?limit=250');records=d.students||[];render();}catch(e){msg(e?.message||'Unable to load student records.');$('#students-table-body').innerHTML='<tr><td class="empty-row" colspan="6">Unable to load student records.</td></tr>';}finally{$('#students-refresh').disabled=false;}}
$('#students-refresh').addEventListener('click',load);$('#student-search').addEventListener('input',render);
if(!token){location.replace('/admin/login?redirect='+encodeURIComponent('/admin/students'));return;}load();
})();
