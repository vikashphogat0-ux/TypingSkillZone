(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
if(!token){location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}
const api=async(url,options={})=>{const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok){const error=new Error(d.error||'Request failed');error.status=r.status;throw error;}return d;};
const showNotice=(text,kind='info')=>{const n=$('#student-notice');if(n){n.hidden=!text;n.textContent=text||'';n.dataset.kind=kind;}};
(async()=>{
 try{const d=await api('/api/user/profile');const user=d.user||{};if(['ADMIN','SUPER_ADMIN','EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER'].includes(String(user.role||'').toUpperCase())){location.replace('/admin');return;}const name=user.name||'Student';$('#student-name').textContent=name;$('#student-avatar').textContent=name.trim().charAt(0).toUpperCase()||'S';$('#student-email').textContent=user.email||'';$('#student-topbar-user').textContent=name;}
 catch(error){if(error.status===401||error.status===403){['tsz_authenticated','tsz_auth_token','tsz_user_name','tsz_user_email'].forEach(k=>{try{localStorage.removeItem(k);}catch{}});location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}showNotice(error.message,'error');}
})();
const path=location.pathname.replace(/\/$/,'')||'/dashboard';
document.querySelectorAll('.student-nav a').forEach(link=>{const href=link.dataset.route;const active=href===path||(href==='/practice'&&path==='/practice')||(href==='/passages'&&path==='/passages');link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');});
const sidebar=$('#student-sidebar'),overlay=$('#student-sidebar-overlay'),menu=$('#student-menu');
const close=()=>{sidebar?.classList.remove('open');overlay?.classList.remove('open');menu?.setAttribute('aria-expanded','false');document.body.style.overflow='';};
menu?.addEventListener('click',()=>{sidebar?.classList.add('open');overlay?.classList.add('open');menu.setAttribute('aria-expanded','true');document.body.style.overflow='hidden';});
overlay?.addEventListener('click',close);document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
document.querySelectorAll('.student-nav a').forEach(a=>a.addEventListener('click',close));
$('#student-logout')?.addEventListener('click',async()=>{
 const button=$('#student-logout');button.disabled=true;button.textContent='Signing out…';
 try{await api('/api/auth/logout',{method:'POST'});}catch{}
 ['tsz_authenticated','tsz_auth_token','tsz_user_name','tsz_user_email'].forEach(k=>{try{localStorage.removeItem(k);}catch{}});
 location.assign('/login');
});
window.TSZStudent={api,showNotice,token};
window.dispatchEvent(new Event('tsz-student-shell-ready'));
})();