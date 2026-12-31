(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
if(!token){location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}
const api=async(url,options={})=>{const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});const d=await r.json().catch(()=>({}));if(!r.ok){const error=new Error(d.error||'Request failed');error.status=r.status;throw error;}return d;};
const showNotice=(text,kind='info')=>{const n=$('#student-notice');if(n){n.hidden=!text;n.textContent=text||'';n.dataset.kind=kind;}};
(async()=>{
 try{const d=await api('/api/user/profile');const user=d.user||{};if(['ADMIN','SUPER_ADMIN','EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER'].includes(String(user.role||'').toUpperCase())){location.replace('/admin');return;}const name=user.name||'Student';$('#student-name').textContent=name;$('#student-avatar').textContent=name.trim().charAt(0).toUpperCase()||'S';$('#student-email').textContent=user.email||'';$('#student-topbar-user').textContent=name;}
 catch(error){if(error?.status===401||error?.status===403{)['tsz_authenticated','tsz_auth_token','tsz_user_name','tsz_user_email'].forEach(k=>{try{localStorage.removeItem(k);}catch{}});location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}showNotice(error?.message || 'Unable to load account details.','error');}
})();
const path=location.pathname.replace(/\/$/,'')||'/dashboard';
const canonicalPath=path.startsWith('/results/')?'/results':({
 '/dashboard/results':'/results',
 '/dashboard/analytics':'/analytics',
 '/dashboard/profile':'/profile'
}[path]||path);
document.querySelectorAll('.student-nav a').forEach(link=>{
 const href=link.dataset.route;
 const active=href===canonicalPath;
 link.classList.toggle('active',active);
 if(active)link.setAttribute('aria-current','page');
 else link.removeAttribute('aria-current');
});
const sidebar=$('#student-sidebar'),overlay=$('#student-sidebar-overlay'),menu=$('#student-menu');
const focusableSelector='a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const isMenuOpen=()=>Boolean(sidebar?.classList.contains('open'));
const syncSidebarAccessibility=()=>{if(!sidebar)return;const mobile=window.matchMedia?.('(max-width:780px)').matches;if(mobile){const hidden=!isMenuOpen();sidebar.inert=hidden;sidebar.setAttribute('aria-hidden',String(hidden));}else{sidebar.inert=false;sidebar.setAttribute('aria-hidden','false');}};
const close=(restoreFocus=true)=>{
 const wasOpen=isMenuOpen();
 sidebar?.classList.remove('open');
 overlay?.classList.remove('open');
 menu?.setAttribute('aria-expanded','false');
 menu?.setAttribute('aria-label','Open menu');
 document.body.style.overflow='';
 syncSidebarAccessibility();
 if(wasOpen&&restoreFocus)menu?.focus();
};
const open=()=>{
 if(!sidebar)return;
 sidebar.classList.add('open');
 overlay?.classList.add('open');
 syncSidebarAccessibility();
 menu?.setAttribute('aria-expanded','true');
 menu?.setAttribute('aria-label','Close menu');
 document.body.style.overflow='hidden';
 sidebar.querySelector(focusableSelector)?.focus();
};
menu?.setAttribute('aria-controls','student-sidebar');
syncSidebarAccessibility();
const handleSidebarResize=()=>{if(!window.matchMedia?.('(max-width:780px)').matches&&isMenuOpen())close(false);else syncSidebarAccessibility();};
window.addEventListener('resize',handleSidebarResize,{passive:true});
menu?.addEventListener('click',()=>isMenuOpen()?close():open());
overlay?.addEventListener('click',()=>close());
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&isMenuOpen()){event.preventDefault();close();return;}
 if(event.key!=='Tab'||!isMenuOpen()||!sidebar)return;
 const focusable=[...sidebar.querySelectorAll(focusableSelector)].filter(node=>node.getClientRects().length);
 if(!focusable.length){event.preventDefault();return;}
 const first=focusable[0],last=focusable[focusable.length-1];
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
});
document.querySelectorAll('.student-nav a').forEach(link=>link.addEventListener('click',()=>close(false)));
$('#student-logout')?.addEventListener('click',async()=>{
 const button=$('#student-logout');button.disabled=true;button.textContent='Signing out…';
 try{await Promise.race([api('/api/auth/logout',{method:'POST',keepalive:true}),new Promise(resolve=>window.setTimeout(resolve,1200))]);}catch{}
 ['tsz_authenticated','tsz_auth_token','tsz_user_name','tsz_user_email'].forEach(k=>{try{localStorage.removeItem(k);}catch{}});
 location.assign('/login');
});
window.TSZStudent={api,showNotice,token};
window.dispatchEvent(new Event('tsz-student-shell-ready'));
})();
