import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("rebuild entry is independent of legacy HTML and stylesheets",()=>{
 const html=read("../frontend/index.html");
 assert.match(html,/\/frontend\/styles\/tokens\.css/);
 assert.match(html,/\/frontend\/styles\/app\.css/);
 assert.doesNotMatch(html,/src\/styles\/(global|site-system|experience-system)\.css/);
 assert.match(html,/\/frontend\/app\/main\.js/);
});

test("rebuild visual system uses its own tokens and avoids legacy global imports",()=>{
 const css=read("../frontend/styles/app.css");
 const tokens=read("../frontend/styles/tokens.css");
 assert.doesNotMatch(css,/src\/styles|site-system|experience-system/);
 assert.match(tokens,/--ink-950:\s*#101C35/);
 assert.match(tokens,/--blue-600:\s*#1769FF/);
 assert.match(tokens,/--canvas:\s*#F4F7FC/);
 assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("student and admin auth use separate credential stores and endpoints",()=>{
 const api=read("../frontend/app/api.js");
 const auth=read("../frontend/app/auth.js");
 assert.match(api,/tsz_auth_token/);
 assert.match(api,/tsz_admin_auth_token/);
 assert.match(auth,/\/api\/auth\/login/);
 assert.match(auth,/\/api\/admin\/auth\/login/);
 assert.doesNotMatch(auth,/clearStudentSession|clearAdminSession/);
});

test("new public routes include category-first exam selection and automatic profile ensure",()=>{
 const main=read("../frontend/app/main.js");
 assert.match(main,/renderCategories\(cachedProfiles/);
 assert.match(main,/\/api\/student\/profiles\/ensure/);
});

test("all rebuilt browser modules pass Node syntax parsing",()=>{
 const modules=["api.js","catalogue.js","main.js","auth.js","student-shell.js","student.js","test.js","results.js","profile.js","admin.js"];
 for(const module of modules){
  const path=fileURLToPath(new URL("../frontend/app/"+module,import.meta.url));
  execFileSync(process.execPath,["--check",path],{stdio:"pipe"});
 }
});

test("administrator styles load only when the administrator workspace is entered",()=>{
 const html=read("../frontend/index.html");
 const main=read("../frontend/app/main.js");
 assert.doesNotMatch(html,/\/frontend\/styles\/admin\.css/);
 assert.match(main,/link\.href='\/frontend\/styles\/admin\.css(?:\?v=[^"']+)?'/);
 assert.match(main,/await ensureAdminStylesheet\(\);const \{renderAdmin\}=await import\("\.\/admin\.js(?:\?v=[^"]+)?"\)/);
});

test("administrator stylesheet covers the complete Passage Studio and admin workspaces",()=>{
 const css=read("../frontend/styles/admin.css");
 const admin=read("../frontend/app/admin.js");
 for(const selector of [".admin-workspace{",".admin-rail{",".profile-admin-card{",".admin-topbar{",".studio-flow{",".destination-groups{",".destination-group-items{",".profile-format-card{",".profile-format-grid{",".studio-preview-grid{",".studio-preview-content{",".studio-global-controls{",".studio-import-summary{",".library-body{",".profile-config-grid{",".role-grid{",".diagnostic-row{"]){
  assert.ok(css.includes(selector),`Missing administrator style rule: ${selector}`);
 }
 for(const className of ["studio-flow","destination-groups","destination-group-items","profile-format-cards","studio-preview-grid","studio-preview-controls","studio-preview-content","studio-global-controls","studio-import-summary","library-body","profile-admin-card","profile-config-grid","role-grid","diagnostic-row"]){
  assert.ok(admin.includes(className),`Admin module no longer contains expected workspace class: ${className}`);
 }
 assert.doesNotMatch(css,/grid-template-columns:250px|min-height:100vh;min-width:0;display:grid/);
 assert.match(css,/@media\(max-width:680px\)/);
 assert.match(css,/@media\(max-width:440px\)/);
});

test("administrator student-profile navigation and diagnostics statuses match the Worker contract",()=>{
 const admin=read("../frontend/app/admin.js");
 const css=read("../frontend/styles/admin.css");
 const worker=read("../src/index.js");
 const start=admin.indexOf("async function renderStudentProfiles()");
 const end=admin.indexOf("async function renderAudit()",start);
 assert.ok(start>=0&&end>start,"Student-profile renderer must remain a distinct route handler");
 const handler=admin.slice(start,end);
 assert.equal((handler.match(/"student-profiles"/g)||[]).length,2,"Both success and error views must activate Student profiles navigation");
 assert.doesNotMatch(handler,/"students"/,"Student-profile views must not activate the Students navigation item");
 assert.match(worker,/status: failed \? 'degraded' : warnings \? 'attention' : 'healthy'/);
 for(const status of ["healthy","attention","degraded"]){assert.ok(css.includes(".status-"+status),`Missing diagnostics status style: ${status}`);}
});

test("Passage Studio wires profile selection, per-profile formatting, preview and library loading",()=>{
 const admin=read("../frontend/app/admin.js");
 const start=admin.indexOf("function bindStudio(){");
 const end=admin.indexOf("function filterPassages",start);
 const studio=admin.slice(start,end);
 assert.doesNotMatch(studio,/\$\("#studio-format"\)/);
 assert.match(studio,/profileSearch\.addEventListener\("input",filterProfileOptions\)/);
 assert.match(studio,/renderProfileFormatterCards\(chosen\)/);
 assert.match(studio,/data-profile-format/);
 assert.match(admin,/profileSelect\.addEventListener\("change",renderStudioPreview\)/);
 assert.match(admin,/candidateSelect\.addEventListener\("change",renderStudioPreview\)/);
 assert.match(studio,/library\.addEventListener\("toggle"/);
 assert.match(studio,/if\(preparedImportGroups\)return/);
 assert.match(admin,/function lockPreparedImportControls\(\)/);
 assert.match(admin,/if\(clear\)clear\.disabled=true/);
 assert.match(admin,/profileFormatState,\s*preparedGroups:preparedImportGroups/);
});

test("prepared Passage Studio imports lock every destination and formatting control",()=>{
 const admin=read("../frontend/app/admin.js");
 const start=admin.indexOf("function lockPreparedImportControls");
 const end=admin.indexOf("function renderProfileFormatterCards",start);
 const lock=admin.slice(start,end);
 assert.match(lock,/destination-profiles input/);
 assert.match(lock,/clear\.disabled=true/);
 assert.match(lock,/difficulty\.disabled=true/);
 assert.match(lock,/profile-format-cards \[data-profile-format\]/);
 assert.match(admin,/function profileFormatStateFor\(profile\)/);
 assert.match(admin,/defaults\.allowedFormats\.includes\(saved\.format\)/);
 assert.match(admin,/lockPreparedImportControls\(\)/);
});

test("student workspace pages share navigation, active route state and sign-out",()=>{
 const shell=read("../frontend/app/student-shell.js");
 const student=read("../frontend/app/student.js");
 const results=read("../frontend/app/results.js");
 const profile=read("../frontend/app/profile.js");
 assert.match(shell,/aria-current="page"/);
 assert.match(shell,/data-student-logout/);
 assert.match(shell,/student-rail-foot/);
 for(const module of [student,results,profile]){
  assert.match(module,/studentShell/);
  assert.match(module,/bindStudentLogout/);
 }
 assert.match(profile,/renderField\("Email address","email",user\.email,"email",true\)/);
 assert.match(profile,/readonly aria-readonly="true"/);
});

test("timed result recovery handles lost completion responses and duplicate result saves",()=>{
 const test=read("../frontend/app/test.js");
 assert.match(test,/sessionCompleted:false/);
 assert.match(test,/async function sessionWasCompleted\(transcript\)/);
 assert.match(test,/saved\?\.status==="completed"&&String\(saved\.typed_text\?\?""\)===transcript/);
 assert.match(test,/error\.payload\?\.resultId/);
 assert.match(test,/state\.status==="awaiting-result"/);
 assert.match(test,/Retry result/);
});

test("exam passage number styling is scoped and information-page styles stay organized",()=>{
 const css=read("../frontend/styles/app.css");
 const extension=css.slice(css.indexOf(".info-page{"));
 assert.match(extension,/\.exam-passage-card \.passage-number\{/);
 assert.doesNotMatch(extension,/^\.passage-number\{/m);
 assert.match(extension,/@media\(max-width:620px\)/);
 assert.match(extension,/\.info-card-copy/);
 assert.match(extension,/\.exam-passage-heading/);
});

test("Passage Studio library requests the full supported admin page",()=>{
 const admin=read("../frontend/app/admin.js");
 assert.match(admin,/api\("\/api\/admin\/passages\?limit=2000"/);
});
