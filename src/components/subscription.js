(() => {
'use strict';
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const notice=document.getElementById('student-notice');
const show=(text,kind='info')=>{notice.hidden=!text;notice.textContent=text||'';notice.dataset.kind=kind;};
const api=async url=>{const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d;};
async function load(){
 const [account,profiles]=await Promise.all([api('/api/user/profile'),api('/api/student/profiles')]);
 const plan=String(account.user?.plan||'free');
 document.getElementById('plan-label').textContent=plan;
 document.getElementById('plan-status').textContent='Stored plan label';
 const list=profiles.profiles||[];
 document.getElementById('plan-exam-count').textContent=list.length+' examination profile(s) currently linked to your account.';
 show('Your profile currently stores the plan label “'+plan+'”. Billing and renewal information is not stored in this system.');
}
if(!token){location.replace('/login?redirect='+encodeURIComponent('/subscription'));return;}
load().catch(error=>show(error.message,'error'));
})();