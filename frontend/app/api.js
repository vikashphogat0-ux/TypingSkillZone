const STUDENT_TOKEN_KEY="tsz_auth_token";
const ADMIN_TOKEN_KEY="tsz_admin_auth_token";
export function readStudentToken(){try{return localStorage.getItem(STUDENT_TOKEN_KEY)||"";}catch{return"";}}
export function readAdminToken(){try{return localStorage.getItem(ADMIN_TOKEN_KEY)||"";}catch{return"";}}
export function writeStudentSession(data){if(!data||typeof data.token!=="string"||!data.token.trim())return;try{localStorage.setItem(STUDENT_TOKEN_KEY,data.token);localStorage.setItem("tsz_authenticated","true");localStorage.setItem("tsz_user_name",data.user?.name||"");localStorage.setItem("tsz_user_email",data.user?.email||"");}catch{}}
export function writeAdminSession(data){if(!data||typeof data.token!=="string"||!data.token.trim())return;try{localStorage.setItem(ADMIN_TOKEN_KEY,data.token);localStorage.setItem("tsz_admin_authenticated","true");localStorage.setItem("tsz_admin_user_name",data.user?.name||"");localStorage.setItem("tsz_admin_user_email",data.user?.email||"");}catch{}}
export function clearStudentSession(){for(const key of ["tsz_auth_token","tsz_authenticated","tsz_user_name","tsz_user_email"]){try{localStorage.removeItem(key);}catch{}}}
export function clearAdminSession(){for(const key of ["tsz_admin_auth_token","tsz_admin_authenticated","tsz_admin_user_name","tsz_admin_user_email"]){try{localStorage.removeItem(key);}catch{}}}
export async function api(path,{token,admin=false,...options}={}){
 const headers=new Headers(options.headers||{});
 headers.set("Accept","application/json");
 if(options.body&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
 const credential=token??(admin?readAdminToken():readStudentToken());
 if(credential)headers.set("Authorization","Bearer "+credential);
const method=String(options.method||"GET").toUpperCase();
const fetchOptions={...options,headers,credentials:"same-origin",cache:options.cache||"no-store"};
let response=await fetch(path,fetchOptions);
if(method==="GET"&&response.status===503){await new Promise(resolve=>setTimeout(resolve,350));response=await fetch(path,fetchOptions);} 
 const type=response.headers.get("content-type")||"";
 const payload=type.includes("application/json")?await response.json().catch(()=>({})):null;
 if(!response.ok){const error=new Error(payload?.error||payload?.message||("Request failed ("+response.status+")"));error.status=response.status;error.payload=payload;throw error;}
 return payload??{};
}
export const getExams=()=>api("/api/exams",{token:""});
export const getExam=code=>api("/api/exams/"+encodeURIComponent(code),{token:""});
