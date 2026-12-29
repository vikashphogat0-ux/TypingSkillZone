import {api,readStudentToken} from "./api.js";
import {escapeHtml} from "./catalogue.js";
import {studentShell,bindStudentLogout} from "./student-shell.js";

const esc=escapeHtml;
const currentPath=typeof location!=="undefined"?location.pathname:"/rebuild";
const ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
const PROFILE_FIELDS=["name","mobile","dateOfBirth","gender","state","district","address","candidateCategory"];

function loginRedirect(){
 location.assign(ROOT+"/login?redirect="+encodeURIComponent(location.pathname+location.search));
}

function renderField(label,name,value,type="text",readOnly=false){
 return '<label class="account-field"><span>'+label+'</span><input name="'+name+'" type="'+type+'" value="'+esc(value??"")+'" autocomplete="off" '+(readOnly?'readonly aria-readonly="true" title="Email changes require verification"':'')+'></label>';
}

function renderOptions(label,name,value,values){
 return '<label class="account-field"><span>'+label+'</span><select name="'+name+'"><option value="">Select</option>'+
  values.map(option=>'<option value="'+esc(option)+'" '+(String(value||"")===option?"selected":"")+'>'+esc(option)+'</option>').join("")+
  '</select></label>';
}

function validSessionId(value){
 const id=Number(value);
 return Number.isSafeInteger(id)&&id>0?id:null;
}

function renderSessions(sessions){
 const validSessions=Array.isArray(sessions)?sessions.filter(session=>session&&validSessionId(session.id)):[];
 if(!validSessions.length)return '<div class="notice">No active sessions are currently available.</div>';
 return validSessions.map(session=>{
  const id=validSessionId(session.id);
  const action=session.is_current
   ?'<span class="session-current">Current</span>'
   :'<button class="button button-outline button-small" type="button" data-revoke-session="'+id+'">Sign out</button>';
  return '<div class="session-row" data-session-row="'+id+'"><span><strong>'+esc(session.user_agent||"Signed-in device")+
   '</strong><small>Last active: '+esc(session.last_seen_at||session.created_at||"Not available")+
   (session.is_current?" · Current session":"")+'</small></span><span>'+esc(session.expires_at||"")+'</span>'+action+'</div>';
 }).join("");
}

function accountContent(user,sessions,sessionWarning=""){
 return '<div class="student-section-head"><div><p class="section-kicker">ACCOUNT SETTINGS</p><h2>Personal information</h2><p>Keep your account details and candidate category current.</p></div></div>'+
  '<form id="account-form" class="account-form">'+
  renderField("Full name","name",user.name)+
  renderField("Email address","email",user.email,"email",true)+
  renderField("Mobile number","mobile",user.mobile,"tel")+
  renderField("Date of birth","dateOfBirth",user.date_of_birth,"date")+
  renderOptions("Gender","gender",user.gender,["male","female","other","prefer-not"])+
  renderField("State","state",user.state)+
  renderField("District","district",user.district)+
  renderOptions("Candidate category","candidateCategory",user.candidate_category,["UR","EWS","OBC","SC","ST","ESM","OH","HH","VH","PWD-OTHERS"])+
  '<label class="account-field account-field-wide"><span>Address</span><textarea name="address" rows="3">'+esc(user.address||"")+'</textarea></label>'+
  '<div class="account-actions"><span id="account-message" role="status" aria-live="polite"></span><button class="button button-primary" type="submit">Save account details</button></div></form>'+
  '<div class="student-section-head"><div><p class="section-kicker">SECURITY</p><h2>Active sessions</h2><p>Review devices signed in to your account. Administrator sessions are stored separately.</p></div></div>'+
  (sessionWarning?'<div class="notice" role="status">Session details could not be loaded. Your account information is still available. '+esc(sessionWarning)+'</div>':"")+
  '<div class="session-list">'+renderSessions(sessions)+'</div>';
}

function bindAccountForm(){
 const form=document.getElementById("account-form");
 if(!form)return;
 form.addEventListener("submit",async event=>{
  event.preventDefault();
  const data=new FormData(form);
  const payload={};
  for(const key of PROFILE_FIELDS){
   const value=String(data.get(key)||"").trim();
   payload[key]=value||null;
  }
  const button=form.querySelector('button[type="submit"]');
  const status=document.getElementById("account-message");
  button.disabled=true;
  status.textContent="Saving…";
  status.dataset.kind="";
  try{
   await api("/api/user/profile",{method:"PUT",body:JSON.stringify(payload)});
   status.textContent="Account details saved.";
   status.dataset.kind="success";
  }catch(error){
   if(error.status===401||error.status===403){loginRedirect();return;}
   status.textContent=error.message;
   status.dataset.kind="error";
  }finally{
   button.disabled=false;
  }
 });
}

function bindSessionRevocation(){
 document.querySelectorAll("[data-revoke-session]").forEach(button=>{
  button.addEventListener("click",async()=>{
   const id=validSessionId(button.dataset.revokeSession);
   if(!id)return;
   if(!confirm("Sign out this device session?"))return;
   button.disabled=true;
   try{
    await api("/api/auth/sessions/"+id,{method:"DELETE"});
    const row=button.closest("[data-session-row]");
    if(row)row.remove();
    const list=document.querySelector(".session-list");
    if(list&&!list.querySelector("[data-session-row]"))list.innerHTML='<div class="notice">No other active sessions are currently available.</div>';
   }catch(error){
    if(error.status===401||error.status===403){loginRedirect();return;}
    button.disabled=false;
    alert(error.message);
   }
  });
 });
}

export async function renderProfile(){
 if(!readStudentToken()){loginRedirect();return;}
 const app=document.getElementById("app");
 app.innerHTML='<div class="state-screen">Loading account settings…</div>';
 try{
  const [profileResult,sessionResult]=await Promise.allSettled([
   api("/api/user/profile"),
   api("/api/auth/sessions")
  ]);
  if(profileResult.status==="rejected")throw profileResult.reason;
  const user=profileResult.value.user||{};
  const sessions=sessionResult.status==="fulfilled"?sessionResult.value.sessions||[]:[];
  const warning=sessionResult.status==="rejected"?sessionResult.reason?.message||"Please try again later.":"";
  app.innerHTML=studentShell("Account",accountContent(user,sessions,warning));
  bindStudentLogout();
  bindAccountForm();
  bindSessionRevocation();
 }catch(error){
  if(error.status===401||error.status===403){loginRedirect();return;}
  app.innerHTML=studentShell("Account",'<div class="notice" data-kind="error">'+esc(error.message)+'</div>');
  bindStudentLogout();
 }
}
