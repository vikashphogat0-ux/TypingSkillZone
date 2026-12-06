(() => {
'use strict';
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
if(!token){location.replace('/login?redirect='+encodeURIComponent('/admin/roles'));return;}
const grid=document.getElementById('role-cards'),message=document.getElementById('roles-message');
fetch('/api/admin/dashboard',{headers:{Authorization:'Bearer '+token,Accept:'application/json'}})
.then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Role assignments could not be loaded.');return data;})
.then(data=>{
 grid.replaceChildren();
 const roles=data.roles||[];
 if(!roles.length){const card=document.createElement('article');card.className='system-status-card';const h=document.createElement('h3');h.textContent='No user accounts yet';const p=document.createElement('p');p.textContent='User roles will appear here when accounts are registered.';card.append(h,p);grid.append(card);return;}
 roles.forEach(item=>{
  const card=document.createElement('article');card.className='system-status-card';
  const h=document.createElement('h3');h.textContent=String(item.role||'Unassigned');
  const p=document.createElement('p');p.textContent=item.role==='ADMIN'?'Platform administration access. Admin routes enforce this role on the server.':item.role==='USER'?'Standard student account access.':'An additional role value exists in the current user table; its permissions must be reviewed before it is used.';
  const count=document.createElement('span');count.className='system-role-count';count.textContent=String(item.user_count)+' account(s)';
  card.append(h,p,count);grid.append(card);
 });
 message.textContent='Role counts were loaded from the current user table. No role changes were made.';
})
.catch(error=>{message.textContent=error.message;grid.innerHTML='<article class="system-status-card"><h3>Unable to load roles</h3><p>The role summary could not be retrieved.</p></article>';});
})();