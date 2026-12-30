(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
let records=[];
const message=$('#institute-create-message');
const msg=(t,ok=false)=>{message.textContent=t;message.classList.toggle('success',ok);};
const api=async(url,options={})=>{const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d;};
const date=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('en-IN');};
function render(){
 const q=($('#institute-search').value||'').trim().toLowerCase();
 const list=records.filter(x=>!q||[x.name,x.code,x.admin_name,x.admin_email,x.email].some(v=>String(v||'').toLowerCase().includes(q)));
 $('#institutes-count').textContent=list.length+' of '+records.length+' institutes';
 $('#institutes-total').textContent=records.length;$('#institutes-active').textContent=records.filter(x=>x.status==='active').length;
 $('#institutes-pending').textContent=records.filter(x=>x.status==='pending').length;$('#institutes-disabled').textContent=records.filter(x=>['suspended','inactive'].includes(x.status)).length;
 const body=$('#institutes-table-body');body.replaceChildren();
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.className='empty-row';td.textContent=q?'No institutes match this search.':'No institutes have been registered yet.';tr.append(td);body.append(tr);return;}
 list.forEach(x=>{
  const tr=document.createElement('tr'),name=document.createElement('td'),strong=document.createElement('strong'),code=document.createElement('div');
  strong.textContent=x.name;code.className='muted-text';code.textContent=x.code;name.append(strong,code);
  const admin=document.createElement('td'),an=document.createElement('strong'),ae=document.createElement('div');an.textContent=x.admin_name;ae.className='muted-text';ae.textContent=x.admin_email;admin.append(an,ae);
  const contact=document.createElement('td');contact.textContent=[x.email,x.phone].filter(Boolean).join(' · ')||'—';
  const plan=document.createElement('td');plan.textContent=x.plan||'basic';
  const status=document.createElement('td'),pill=document.createElement('span');pill.className='status-pill status-pill--'+String(x.status||'unknown');pill.textContent=x.status;status.append(pill);
  const registered=document.createElement('td');registered.textContent=date(x.registered_at);
  const action=document.createElement('td'),select=document.createElement('select');select.setAttribute('aria-label','Update status for '+x.name);
  ['active','pending','suspended','inactive'].forEach(s=>select.add(new Option(s[0].toUpperCase()+s.slice(1),s)));select.value=x.status||'active';
  select.addEventListener('change',async()=>{select.disabled=true;try{await api('/api/institutes/'+encodeURIComponent(x.id),{method:'PATCH',body:JSON.stringify({status:select.value})});msg('Institute status updated.',true);await load();}catch(e){msg(e?.message);select.value=x.status;select.disabled=false;}});
  action.append(select);tr.append(name,admin,contact,plan,status,registered,action);body.append(tr);
 });
}
async function load(){ $('#institutes-refresh').disabled=true;try{const d=await api('/api/institutes');records=d.institutes||[];render();}catch(e){msg(e?.message);$('#institutes-table-body').innerHTML='<tr><td class="empty-row" colspan="7">Unable to load institutes.</td></tr>';}finally{$('#institutes-refresh').disabled=false;}}
$('#institute-search').addEventListener('input',render);$('#institutes-refresh').addEventListener('click',load);
$('#institute-create-form').addEventListener('submit',async e=>{
 e.preventDefault();const b=$('#institute-create-submit');b.disabled=true;msg('');
 const value=id=>$('#'+id).value.trim();
 const payload={name:value('institute-name'),code:value('institute-code'),adminName:value('institute-admin-name'),adminEmail:value('institute-admin-email'),adminPhone:value('institute-admin-phone'),email:value('institute-email'),phone:value('institute-phone'),address:value('institute-address'),city:value('institute-city'),state:value('institute-state'),pincode:value('institute-pincode'),plan:value('institute-plan')};
 Object.keys(payload).forEach(k=>{if(payload[k]==='')delete payload[k];});
 try{await api('/api/institutes',{method:'POST',body:JSON.stringify(payload)});$('#institute-create-form').reset();msg('Institute record created.',true);await load();}catch(err){msg(err?.message);}finally{b.disabled=false;}
});
if(!token){location.replace('/admin/login?redirect='+encodeURIComponent('/admin/institutes'));return;}load();
})();
