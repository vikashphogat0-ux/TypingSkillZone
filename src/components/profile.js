(() => {
'use strict';
const $=selector=>document.querySelector(selector);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const message=$('#profile-message');
const sessionsMessage=$('#sessions-message');
const msg=(text,success=false)=>{message.textContent=text;message.classList.toggle('success',Boolean(success));};
const sessionMsg=(text,success=false)=>{sessionsMessage.textContent=text;sessionsMessage.classList.toggle('success',Boolean(success));};
const api=async(url,options={})=>{
 const r=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.error||'Request failed');
 return d;
};
const date=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'});};
const dateTime=v=>{const raw=String(v||'');const normalized=raw.includes('T')?raw:raw.replace(' ','T')+'Z';const d=new Date(normalized);return Number.isNaN(d.getTime())?'—':d.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});};
function render(user){
 $('#account-name').value=user.name||'';
 $('#account-email').value=user.email||'';
 $('#account-mobile').value=user.mobile||'';
 $('#account-dob').value=user.date_of_birth?String(user.date_of_birth).slice(0,10):'';
 $('#account-gender').value=user.gender||'';
 $('#account-candidate-category').value=user.candidate_category||'';
 $('#account-state').value=user.state||'';
 $('#account-district').value=user.district||'';
 $('#account-address').value=user.address||'';
 $('#account-role').value=user.role||'USER';
 $('#account-created').value=date(user.created_at);
 $('#profile-status').textContent=(user.status||'active')+' · '+(Number.isFinite(Number(user.profileCompletion))?Number(user.profileCompletion):0)+'% profile complete';
}
function clearLocalSession(){
 ['tsz_authenticated','tsz_auth_token','tsz_user_name','tsz_user_email'].forEach(key=>{try{localStorage.removeItem(key);}catch{}});
}
function renderSessions(sessions){
 const list=$('#sessions-list');
 list.replaceChildren();
 if(!sessions.length){
  const empty=document.createElement('p');empty.className='student-muted';empty.textContent='No active sessions were found.';
  list.append(empty);return;
 }
 for(const session of sessions){
  const row=document.createElement('div');row.className='student-session-row';
  const details=document.createElement('div');details.className='student-session-details';
  const title=document.createElement('strong');
  title.textContent=session.is_current?'Current session':'Signed-in device';
  const metadata=document.createElement('p');metadata.className='student-muted';
  metadata.textContent=[session.user_agent||'Unknown browser',session.ip_address||'IP unavailable','Last active '+dateTime(session.last_seen_at||session.created_at),session.remember_me?'Remember me enabled':'Standard session'].join(' · ');
  const expiry=document.createElement('small');expiry.className='student-muted';expiry.textContent='Expires '+dateTime(session.expires_at);
  details.append(title,metadata,expiry);
  const action=document.createElement('div');action.className='student-session-action';
  if(session.is_current){
   const current=document.createElement('span');current.className='student-status-pill';current.textContent='This device';action.append(current);
  }else{
   const revoke=document.createElement('button');revoke.type='button';revoke.className='btn btn-outline btn-sm';revoke.textContent='Revoke';
   revoke.addEventListener('click',()=>revokeSession(session.id,false));
   action.append(revoke);
  }
  row.append(details,action);list.append(row);
 }
}
async function loadSessions(){
 const button=$('#sessions-refresh');button.disabled=true;sessionMsg('');
 try{const data=await api('/api/auth/sessions');renderSessions(data.sessions||[]);}
 catch(error){sessionMsg(error?.message);$('#sessions-list').textContent='Unable to load active sessions.';}
 finally{button.disabled=false;}
}
async function revokeSession(id,isCurrent){
 sessionMsg('');
 try{
  await api('/api/auth/sessions/'+encodeURIComponent(id),{method:'DELETE'});
  if(isCurrent){clearLocalSession();location.replace('/login');return;}
  sessionMsg('Session revoked successfully.',true);await loadSessions();
 }catch(error){sessionMsg(error?.message);}
}
async function load(){
 const data=await api('/api/user/profile');render(data.user||{});await loadSessions();
}
$('#account-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=$('#account-save');button.disabled=true;msg('');
 const payload={
  name:$('#account-name').value.trim(),
  mobile:$('#account-mobile').value.trim(),
  dateOfBirth:$('#account-dob').value,
  gender:$('#account-gender').value,
  candidateCategory:$('#account-candidate-category').value,
  state:$('#account-state').value.trim(),
  district:$('#account-district').value.trim(),
  address:$('#account-address').value.trim()
 };
 // Empty optional profile fields are explicit clears, not omitted updates.
 for (const key of ['mobile','dateOfBirth','gender','candidateCategory','state','district','address']) {
  if (payload[key] === '') payload[key] = null;
 }
 try{
  const data=await api('/api/user/profile',{method:'PUT',body:JSON.stringify(payload)});
  render(data.user||{});msg('Profile details updated successfully.',true);
  $('#student-name').textContent=data.user?.name||'';
  $('#student-avatar').textContent=(data.user?.name||'S').trim().charAt(0).toUpperCase();
  $('#student-topbar-user').textContent=data.user?.name||'';
 }catch(error){msg(error?.message);}
 finally{button.disabled=false;}
});
$('#sessions-refresh').addEventListener('click',loadSessions);
$('#sessions-revoke-all').addEventListener('click',async()=>{
 sessionMsg('');
 try{
  const data=await api('/api/auth/sessions');
  const others=(data.sessions||[]).filter(session=>!session.is_current);
  for(const session of others)await api('/api/auth/sessions/'+encodeURIComponent(session.id),{method:'DELETE'});
  sessionMsg(others.length?String(others.length)+' other session(s) revoked.':'There were no other active sessions.',true);
  await loadSessions();
 }catch(error){sessionMsg(error?.message);}
});
$('#sessions-signout-all').addEventListener('click',async()=>{
 const button=$('#sessions-signout-all');button.disabled=true;sessionMsg('');
 try{await api('/api/auth/logout-all',{method:'POST'});}
 catch(error){sessionMsg(error?.message);button.disabled=false;return;}
 clearLocalSession();location.replace('/login?reason=signed-out-everywhere');
});
if(!token){location.replace('/login?redirect='+encodeURIComponent('/profile'));return;}
load().catch(error=>{const notice=$('#student-notice');notice.hidden=false;notice.dataset.kind='error';notice.textContent=error?.message;});
})();
