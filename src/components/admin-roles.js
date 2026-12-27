(() => {
'use strict';
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
const grid=document.getElementById('role-cards');
const message=document.getElementById('roles-message');
const panel=document.getElementById('role-assignment-panel');
const form=document.getElementById('role-assignment-form');
const assignmentMessage=document.getElementById('role-assignment-message');
const submit=document.getElementById('role-assignment-submit');

async function api(url,options={}){
 const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Request could not be completed.');
 return data;
}
function el(tag,className,text){
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(text!==undefined)node.textContent=String(text);
 return node;
}
function renderRoles(roles){
 grid.replaceChildren();
 if(!roles.length){
  grid.append(el('article','system-status-card','No roles are configured.'));
  return;
 }
 for(const role of roles){
  const card=el('article','system-status-card');
  card.append(el('h3','',role.name||role.code));
  card.append(el('p','',role.description||'No role description has been configured.'));
  card.append(el('span','system-role-count',String(role.user_count||0)+' account(s)'));
  const permissions=el('div','role-permissions');
  if(!(role.permissions||[]).length){
   permissions.append(el('span','role-permission-empty','No permissions assigned'));
  }else{
   for(const item of role.permissions){
    const chip=el('span','role-permission',item.code);
    chip.title=item.description||item.code;
    permissions.append(chip);
   }
  }
  card.append(permissions);
  grid.append(card);
 }
}
async function load(){
 const [rolesData,profileData]=await Promise.all([
  api('/api/admin/roles'),
  api('/api/user/profile')
 ]);
 renderRoles(rolesData.roles||[]);
 const currentRole=profileData.user?.role;
 if(currentRole==='SUPER_ADMIN')panel.hidden=false;
 message.textContent='Role definitions and permission assignments are current from the database.';
}
form?.addEventListener('submit',async event=>{
 event.preventDefault();
 assignmentMessage.textContent='';
 const userId=Number(document.getElementById('role-user-id').value);
 const role=document.getElementById('role-next-role').value;
 if(!Number.isSafeInteger(userId)||userId<=0){
  assignmentMessage.textContent='Enter a valid user ID.';
  return;
 }
 if(!window.confirm('Assign '+role+' to user ID '+userId+'? Their active sessions will be revoked.'))return;
 submit.disabled=true;submit.textContent='Updating…';
 try{
  const data=await api('/api/admin/users/'+encodeURIComponent(userId)+'/role',{method:'PATCH',body:JSON.stringify({role})});
  assignmentMessage.textContent=data.message||'Role updated successfully.';
  form.reset();
  await load();
 }catch(error){
  assignmentMessage.textContent=error.message;
 }finally{
  submit.disabled=false;submit.textContent='Assign role';
 }
});
if(!token){location.replace('/admin/login?redirect='+encodeURIComponent('/admin/roles'));return;}
load().catch(error=>{
 message.textContent=error.message;
 grid.replaceChildren(el('article','system-status-card','Unable to load role permissions.'));
});
})();
