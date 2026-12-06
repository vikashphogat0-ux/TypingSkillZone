(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const message=$('#profile-message'),msg=(text,ok=false)=>{message.textContent=text;message.classList.toggle('success',Boolean(ok));};
const api=async(url,options={})=>{const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d;};
const date=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});};
function render(user){
 $('#account-name').value=user.name||'';$('#account-email').value=user.email||'';$('#account-role').value=user.role||'USER';$('#account-created').value=date(user.created_at);
 $('#profile-status').textContent=user.status||'active';
}
async function load(){const d=await api('/api/user/profile');render(d.user||{});}
$('#account-form').addEventListener('submit',async e=>{
 e.preventDefault();const button=$('#account-save');button.disabled=true;msg('');
 const name=$('#account-name').value.trim();
 try{const d=await api('/api/user/profile',{method:'PUT',body:JSON.stringify({name})});render(d.user||{});msg('Profile name updated successfully.',true);$('#student-name').textContent=d.user.name;$('#student-avatar').textContent=(d.user.name||'S').trim().charAt(0).toUpperCase();$('#student-topbar-user').textContent=d.user.name;}
 catch(error){msg(error.message);}
 finally{button.disabled=false;}
});
if(!token){location.replace('/login?redirect='+encodeURIComponent('/profile'));return;}
load().catch(error=>{const notice=$('#student-notice');notice.hidden=false;notice.dataset.kind='error';notice.textContent=error.message;});
})();