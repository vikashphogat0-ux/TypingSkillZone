(() => {
'use strict';
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const notice=document.getElementById('student-notice');
const show=(text,kind='info')=>{if(!notice)return;notice.hidden=!text;notice.textContent=text||'';notice.dataset.kind=kind;};
const api=async url=>{const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d;};
async function load(){
 const profiles=await api('/api/student/profiles');
 const plan='Free';
 document.getElementById('plan-label').textContent=plan;
 document.getElementById('plan-status').textContent='All features free';
 const list=profiles.profiles||[];
 document.getElementById('plan-exam-count').textContent=list.length+' examination profile(s) currently linked to your account.';
 show('TypingSkillZone is currently free to use. No paid subscription, premium passage restriction or renewal payment is required.');
}
if(!token){location.replace('/login?redirect='+encodeURIComponent('/subscription'));return;}
load().catch(error=>show(error?.message || 'Unable to load subscription details.','error'));
})();
