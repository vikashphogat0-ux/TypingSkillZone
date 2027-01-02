import {api,clearStudentSession} from "./api.js";
import {escapeHtml} from "./catalogue.js";
const esc=escapeHtml;
const currentPath=typeof location!=="undefined"?location.pathname:"/rebuild";
const ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
const NAVIGATION=[["home","/","⌂","Home"],["learn","/learn","⌨","Learn typing"],["dashboard","/dashboard","▦","Dashboard"],["exams","/exams","▤","Examinations"],["passages","/passages","▥","Passage library"],["results","/results","▧","Results"],["analytics","/analytics","⌁","Analytics"],["profile","/profile","◉","Account"],["pricing","/pricing","\u2605","Pricing / Plans"]];
function readStoredStudentName(){
 try{return localStorage.getItem("tsz_user_name")||localStorage.getItem("tsz_user_email")||"";}catch{return "";}
}
export function hydrateStudentShellUser(){
 const name=readStoredStudentName();
 if(typeof document==="undefined")return;
 document.querySelectorAll("[data-student-user-name]").forEach(el=>{
  if(name){el.textContent=name;el.hidden=false;}else{el.textContent="";el.hidden=true;}
 });
}
function activeNavigationKey(){
 const path=ROOT&&currentPath.startsWith(ROOT)?currentPath.slice(ROOT.length)||"/":currentPath;
 if(path.startsWith("/results"))return "results";
 if(path.startsWith("/analytics"))return "analytics";
 if(path.startsWith("/passages"))return "passages";
 if(path.startsWith("/pricing")||path.startsWith("/subscription"))return "pricing"; if(path.startsWith("/profile"))return "profile";
 if(path.startsWith("/exams"))return "exams";
 return path==="/dashboard"?"dashboard":"";
}
export function studentShell(title,content){
 const active=activeNavigationKey();
 const userName=readStoredStudentName();
 const links=NAVIGATION.map(([key,path,icon,label])=>'<a href="'+ROOT+path+'" '+(active===key?'aria-current="page"':'')+'>'+icon+'　'+label+'</a>').join("");
 return '<div class="student-workspace"><aside class="student-rail"><a class="brand" href="'+(ROOT||"/")+'"><img class="brand-logo" src="/icons/brand/Typing_Skill_Zone_Profile_Logo_800x800.jpg" alt="TypingSkillZone" width="36" height="36"><span class="brand-name">TypingSkill<span>Zone</span></span></a><nav class="student-nav" aria-label="Student workspace">'+links+'</nav><div class="student-rail-foot"><a href="'+(ROOT||"/")+'">← Back to website</a></div></aside><main class="student-main"><header class="student-top"><div><span class="section-kicker">STUDENT WORKSPACE</span><h1>'+esc(title)+'</h1></div><div class="student-top-actions"><span class="student-user-chip" data-student-user-name'+(userName?'':' hidden')+'>'+esc(userName)+'</span><a class="button button-outline button-small" href="'+ROOT+'/exams">Explore exams</a><button class="button button-quiet button-small" type="button" data-student-logout>Sign out</button></div></header><section class="student-content">'+content+'</section></main></div>';
}
export function bindStudentLogout(){
 hydrateStudentShellUser();
 document.querySelectorAll("[data-student-logout]").forEach(button=>{
  if(button.dataset.bound==="true")return;
  button.dataset.bound="true";
  button.addEventListener("click",async()=>{
   button.disabled=true;
   try{await Promise.race([api("/api/auth/logout",{method:"POST",keepalive:true}),new Promise(resolve=>window.setTimeout(resolve,1200))]);}catch{}
   clearStudentSession();
   location.assign(ROOT+"/login");
  });
 });
}
