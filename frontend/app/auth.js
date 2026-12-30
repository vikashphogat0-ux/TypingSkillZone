import {api,writeStudentSession,writeAdminSession} from "./api.js";
const currentPath=typeof location!=="undefined"?location.pathname:"/rebuild";
const ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const shell=(title,subtitle,content)=>`<main class="container section" style="max-width:560px"><div class="feature-card" style="padding:30px"><a class="brand" href="${ROOT||'/'}" style="color:var(--ink-950)"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a><p class="section-kicker" style="margin-top:28px">SECURE ACCOUNT ACCESS</p><h1 style="margin:0;color:var(--ink-950);font:700 34px/1.1 var(--font-display)">${esc(title)}</h1><p style="margin:10px 0 24px;color:var(--ink-600)">${esc(subtitle)}</p>${content}</div></main>`;
function feedback(message,kind="error"){const node=document.getElementById("auth-feedback");if(node){node.hidden=!message;node.dataset.kind=kind;node.textContent=message||"";}}
function safeRedirect(value,fallback,admin=false){
 const path=String(value||"");
 if(!path.startsWith("/")||path.startsWith("//"))return fallback;
 const scopedPath=ROOT?(path===ROOT?"/":path.startsWith(ROOT+"/")?path.slice(ROOT.length):""):path;
 if(!scopedPath||scopedPath.startsWith("//"))return fallback;
 const routePath=scopedPath.split(/[?#]/,1)[0];
 const allowed=admin
  ?routePath==="/admin"||(routePath.startsWith("/admin/")&&!routePath.startsWith("/admin/login"))
  :/^\/(?:dashboard|exams|passages|results|analytics|profile|test)(?:\/|$)/.test(routePath);
 return allowed?path:fallback;
}
function field(label,name,type="text",attrs=""){return '<label style="display:block;margin:14px 0 6px;font-size:12px;font-weight:650;color:var(--ink-700)" for="auth-'+name+'">'+label+'</label><input id="auth-'+name+'" name="'+name+'" type="'+type+'" '+attrs+' required style="width:100%;height:46px;padding:0 13px;border:1px solid var(--border-strong);border-radius:9px;background:#fff;color:var(--ink-900)">';}
export function renderLoginPage(admin=false){
 const params=new URLSearchParams(location.search),fallback=admin?ROOT+"/admin":ROOT+"/dashboard";
  const redirect=safeRedirect(params.get("redirect"),fallback,admin);
 const title=admin?"Administrator sign in":"Welcome back";
 const subtitle=admin?"Access the separate TypingSkillZone administration workspace.":"Sign in to continue your examination preparation.";
 const form='<div id="auth-feedback" class="notice" role="alert" hidden></div><form id="auth-form" novalidate>'+
 field("Email address","email","email",'autocomplete="username"')+
 field("Password","password","password",'autocomplete="current-password" minlength="8"')+
 '<label style="display:flex;align-items:center;gap:9px;margin:15px 0;font-size:12px;color:var(--ink-600)"><input type="checkbox" name="rememberMe" style="width:16px;height:16px"> Keep me signed in</label>'+
 '<button class="button button-primary" type="submit" style="width:100%">Sign in securely →</button></form>'+
 (admin?'<p style="margin:18px 0 0;font-size:12px;color:var(--ink-600)">Student account? <a class="text-link" href="'+ROOT+'/login">Student sign in</a></p>':'<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:18px;font-size:12px"><a class="text-link" href="'+ROOT+'/forgot-password">Forgot password?</a><span>New here? <a class="text-link" href="'+ROOT+'/register">Create an account</a></span></div><p style="margin:15px 0 0;font-size:12px"><a class="text-link" href="'+ROOT+'/admin/login">Administrator sign in</a></p>');
 return shell(title,subtitle,form);
}
export function renderRegisterPage(){
 const form='<div id="auth-feedback" class="notice" role="alert" hidden></div><form id="register-form" novalidate>'+
 field("Full name","name","text",'autocomplete="name" minlength="2" maxlength="100"')+
 field("Email address","email","email",'autocomplete="email"')+
 field("Mobile number","mobile","tel",'autocomplete="tel" minlength="8" maxlength="20"')+
 field("Password","password","password",'autocomplete="new-password" minlength="8" maxlength="128"')+
 '<label style="display:flex;align-items:flex-start;gap:9px;margin:18px 0;font-size:12px;color:var(--ink-600)"><input type="checkbox" name="termsAccepted" required style="width:16px;height:16px;margin-top:2px"> I agree to the <a class="text-link" href="'+ROOT+'/terms">Terms of Service</a> and <a class="text-link" href="'+ROOT+'/privacy">Privacy Policy</a>.</label>'+
 '<button class="button button-primary" type="submit" style="width:100%">Create free account →</button></form>'+
 '<p style="margin:18px 0 0;font-size:12px;color:var(--ink-600)">Already registered? <a class="text-link" href="'+ROOT+'/login">Sign in</a></p>';
 return shell("Create your account","Free access to your exam-specific typing practice workspace.",form);
}
function renderVerification(email){
 const form='<div id="auth-feedback" class="notice" role="alert" hidden></div><p style="font-size:13px;color:var(--ink-600)">Enter the six-digit code sent to <strong>'+esc(email)+'</strong>. The code expires after 24 hours.</p><form id="verify-form" novalidate>'+
 field("Email address","email","email",'value="'+esc(email)+'" readonly')+
 field("Verification code","code","text",'inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" minlength="6" maxlength="6"')+
 '<button class="button button-primary" type="submit" style="width:100%">Verify email address</button></form>'+
 '<button class="button button-outline" type="button" id="resend-code" style="width:100%;margin-top:10px">Resend verification code</button>';
 document.getElementById("app").innerHTML=shell("Verify your email","One final step to activate your account.",form);
 document.getElementById("verify-form").addEventListener("submit",async e=>{e.preventDefault();const data=new FormData(e.currentTarget);const code=String(data.get("code")||"").trim();if(!/^\d{6}$/.test(code)){feedback("Enter the six-digit verification code.");return;}const button=e.currentTarget.querySelector("button[type=submit]");button.disabled=true;try{const result=await api("/api/auth/verify-email",{token:"",method:"POST",body:JSON.stringify({email,code})});if(!result||typeof result.token!=="string"||!result.token.trim())throw new Error("Sign-in did not return a valid session token. Please try again.");writeStudentSession(result);location.assign(ROOT+"/dashboard");}catch(error){feedback(error?.message||"Something went wrong. Please try again.");}finally{button.disabled=false;}});
 document.getElementById("resend-code").addEventListener("click",async e=>{e.currentTarget.disabled=true;try{const result=await api("/api/auth/resend-verification",{token:"",method:"POST",body:JSON.stringify({email})});feedback(result.message||"If verification is pending, a new code will be sent.","success");}catch(error){feedback(error?.message||"Something went wrong. Please try again.");}finally{e.currentTarget.disabled=false;}});
}

export function renderForgotPasswordPage(){
 const form='<div id="auth-feedback" class="notice" role="status" hidden></div><form id="forgot-form" novalidate>'+field("Email address","email","email",'autocomplete="email"')+'<button class="button button-primary" type="submit" style="width:100%">Send password reset link</button></form><p style="margin:18px 0 0;font-size:12px"><a class="text-link" href="'+ROOT+'/login">Back to sign in</a></p>';
 return shell("Reset your password","Enter the email address associated with your account. If it is active, we will send a secure reset link.",form);
}
export function renderResetPasswordPage(){
 const params=new URLSearchParams(location.search),email=params.get("email")||"",token=params.get("token")||"";
 const form='<div id="auth-feedback" class="notice" role="status" hidden></div>'+(!email||!token?'<div class="notice" data-kind="error">This password reset link is incomplete. Request a new link to continue.</div>':'<form id="reset-form" novalidate>'+field("Email address","email","email",'value="'+esc(email)+'" readonly autocomplete="email"')+'<input type="hidden" name="token" value="'+esc(token)+'">'+field("New password","password","password",'autocomplete="new-password" minlength="8" maxlength="128"')+field("Confirm new password","confirmPassword","password",'autocomplete="new-password" minlength="8" maxlength="128"')+'<button class="button button-primary" type="submit" style="width:100%">Save new password</button></form>')+'<p style="margin:18px 0 0;font-size:12px"><a class="text-link" href="'+ROOT+'/login">Back to sign in</a></p>';
 return shell("Choose a new password","Use a strong password of at least eight characters.",form);
}

export function bindAuthPage(kind){
 if(kind==="forgot"){
  document.getElementById("forgot-form")?.addEventListener("submit",async e=>{e.preventDefault();const email=String(new FormData(e.currentTarget).get("email")||"").trim();const button=e.currentTarget.querySelector("button[type=submit]");button.disabled=true;try{const result=await api("/api/auth/forgot-password",{token:"",method:"POST",body:JSON.stringify({email})});feedback(result.message||"If an active account exists for this email, a reset link will be sent.","success");}catch(error){feedback(error?.message||"Something went wrong. Please try again.");}finally{button.disabled=false;}});
  return;
 }
 if(kind==="reset"){
  document.getElementById("reset-form")?.addEventListener("submit",async e=>{e.preventDefault();const data=new FormData(e.currentTarget),email=String(data.get("email")||""),token=String(data.get("token")||""),password=String(data.get("password")||""),confirmPassword=String(data.get("confirmPassword")||"");if(password!==confirmPassword){feedback("The password confirmation does not match.");return;}const button=e.currentTarget.querySelector("button[type=submit]");button.disabled=true;try{const result=await api("/api/auth/reset-password",{token:"",method:"POST",body:JSON.stringify({email,token,password})});feedback(result.message||"Password reset successful. Sign in with your new password.","success");setTimeout(()=>location.assign(ROOT+"/login"),1200);}catch(error){feedback(error?.message||"Something went wrong. Please try again.");}finally{button.disabled=false;}});
  return;
 }
 if(kind==="register"){
  document.getElementById("register-form")?.addEventListener("submit",async e=>{e.preventDefault();const data=new FormData(e.currentTarget);const payload={name:String(data.get("name")||"").trim(),email:String(data.get("email")||"").trim(),mobile:String(data.get("mobile")||"").trim(),password:String(data.get("password")||""),termsAccepted:data.get("termsAccepted")==="on",marketingOptIn:false};const button=e.currentTarget.querySelector("button[type=submit]");button.disabled=true;try{const result=await api("/api/auth/register",{token:"",method:"POST",body:JSON.stringify(payload)});renderVerification(payload.email);feedback(result.message||"Verification code sent.","success");}catch(error){feedback(error?.message||"Something went wrong. Please try again.");}finally{button.disabled=false;}});
  return;
 }
 const admin=kind==="admin-login";
 document.getElementById("auth-form")?.addEventListener("submit",async e=>{e.preventDefault();const data=new FormData(e.currentTarget);const payload={email:String(data.get("email")||"").trim(),password:String(data.get("password")||""),rememberMe:data.get("rememberMe")==="on"};const button=e.currentTarget.querySelector("button[type=submit]");button.disabled=true;button.textContent="Signing in…";try{const result=await api(admin?"/api/admin/auth/login":"/api/auth/login",{token:"",method:"POST",body:JSON.stringify(payload)});if(!result||typeof result.token!=="string"||!result.token.trim())throw new Error("Sign-in did not return a valid session token. Please try again.");if(admin){writeAdminSession(result);}else{writeStudentSession(result);}const redirect=safeRedirect(new URLSearchParams(location.search).get("redirect"),admin?ROOT+"/admin":ROOT+"/dashboard",admin);location.assign(redirect);}catch(error){feedback(error?.message||"Something went wrong. Please try again.");}finally{button.disabled=false;button.textContent="Sign in securely →";}});
}
