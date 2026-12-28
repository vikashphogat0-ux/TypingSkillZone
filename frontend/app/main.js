import {api,getExams,getExam,readStudentToken} from "./api.js";
import {renderLoginPage,renderRegisterPage,renderForgotPasswordPage,renderResetPasswordPage,bindAuthPage} from "./auth.js";
import {renderDashboard,renderPassages} from "./student.js";
import {renderTest} from "./test.js";
import {renderResults,renderResultDetail,renderAnalytics} from "./results.js";
import {renderProfile} from "./profile.js";
import {renderAdmin} from "./admin.js";
import {renderCategories,renderFamilyFilters,getGroup,escapeHtml} from "./catalogue.js";

const currentPath=typeof location!=="undefined"?location.pathname:"/rebuild";
const ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
const app=typeof document!=="undefined"?document.getElementById("app"):null;
const path=currentPath.replace(/\/$/,"")||ROOT||"/";
const route=ROOT&&(path===ROOT||path.startsWith(ROOT+"/"))?path.slice(ROOT.length)||"/":path;
const esc=escapeHtml;
const nav=(active="")=>`<header class="site-header"><div class="container header-inner">
 <a class="brand" href="${ROOT}" aria-label="TypingSkillZone home"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a>
 <button class="menu-toggle" type="button" aria-label="Open navigation" aria-expanded="false" data-menu-toggle>☰</button>
 <nav class="main-nav" data-main-nav aria-label="Main navigation">
  <a href="${ROOT}" ${active==="home"?'aria-current="page"':""}>Home</a><a href="${ROOT}/exams" ${active==="exams"?'aria-current="page"':""}>Examinations</a>
  <a href="${ROOT}/practice">Practice</a><a href="${ROOT}/passages">Passage library</a>
  <a href="${ROOT}/about">About</a>
 </nav>
 <div class="header-actions"><a class="button button-quiet" style="color:#fff" href="${ROOT}/login?redirect=${encodeURIComponent(ROOT + "/dashboard")}">Sign in</a><a class="button button-primary" href="${ROOT}/register">Create free account</a></div>
 </div></header>`;
const footer=()=>`<footer class="site-footer"><div class="container"><div class="footer-main">
 <div class="footer-brand"><a class="brand" href="${ROOT}"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a><p>Focused, exam-specific typing practice for government recruitment examinations. Practise with clear rules, structured passages and meaningful result review.</p></div>
 <div class="footer-group"><h3>Platform</h3><a href="${ROOT}/exams">Examinations</a><a href="${ROOT}/practice">Timed practice</a><a href="${ROOT}/passages">Passage library</a></div>
 <div class="footer-group"><h3>Account</h3><a href="${ROOT}/login">Student sign in</a><a href="${ROOT}/register">Create account</a><a href="${ROOT}/admin/login">Administrator sign in</a></div>
 <div class="footer-group"><h3>Information</h3><a href="${ROOT}/about">About</a><a href="${ROOT}/contact">Contact</a><a href="${ROOT}/privacy">Privacy</a><a href="${ROOT}/terms">Terms</a></div>
 </div><div class="footer-bottom"><span>© ${new Date().getFullYear()} TypingSkillZone</span><span>Independent examination practice platform</span></div></div></footer>`;
const preview=()=>`<div class="hero-preview" aria-label="Illustration of a timed typing session"><div class="preview-window">
 <div class="preview-top"><span class="preview-dots"><i></i><i></i><i></i></span><span>EXAM SIMULATION PREVIEW</span><span style="color:#147A4A">READY</span></div>
 <div class="preview-body"><div class="preview-profile"><span class="preview-emblem">SSC</span><span><strong>SSC CHSL · English</strong><small>Configured examination profile</small></span></div>
 <span class="preview-label">PASSAGE REFERENCE</span><div class="preview-passage">The development of public institutions requires careful planning, consistent administration and a clear understanding of the responsibilities assigned to every department. <mark>Accuracy</mark> and steady practice help candidates prepare for a formal typing assessment.</div>
 <span class="preview-label">TYPING WORKSPACE</span><div class="preview-input">The development of public institutions requires careful<span class="preview-caret"></span></div>
 <div class="preview-status"><span>◷ Timed attempt</span><span>Rules applied by selected profile</span></div></div></div></div>`;
function homePage(){return nav("home")+`<main><section class="hero"><div class="container hero-grid"><div>
 <p class="eyebrow">GOVERNMENT EXAM TYPING PRACTICE</p><h1>Prepare with purpose. <em>Type with confidence.</em></h1>
 <p class="hero-copy">Practise for government typing and data-entry examinations with profile-specific rules, organised passages and clear performance review—built around the exam you are preparing for.</p>
 <div class="hero-actions"><a class="button button-primary" href="${ROOT}/exams">Explore examinations <span aria-hidden="true">→</span></a><a class="button button-light" href="${ROOT}/register">Start free practice</a></div>
 <div class="hero-proof"><span><i class="proof-check">✓</i> English & Hindi</span><span><i class="proof-check">✓</i> Exam-specific rules</span><span><i class="proof-check">✓</i> Detailed result review</span></div>
 </div>${preview()}</div></section>
 <section class="trust-strip"><div class="container trust-grid">
 <div class="trust-item"><span class="trust-icon">⌨</span><span><strong>Exam-specific practice</strong><small>Configured timing and input rules</small></span></div>
 <div class="trust-item"><span class="trust-icon">▤</span><span><strong>Structured passage library</strong><small>Browse material by examination</small></span></div>
 <div class="trust-item"><span class="trust-icon">↗</span><span><strong>Meaningful performance review</strong><small>Understand speed, accuracy and errors</small></span></div>
 </div></section>
 <section class="section"><div class="container"><div class="section-heading"><div><p class="section-kicker">FIND YOUR EXAM</p><h2>Choose your examination category.</h2><p>Start with the recruiting body. Expand a category to see only its configured typing profiles.</p></div><a class="text-link" href="${ROOT}/exams">View all examinations →</a></div>
 <div id="home-categories" class="category-list"><div class="notice">Loading configured examination profiles…</div></div></div></section>
 <section class="section section-white"><div class="container"><div class="section-heading"><div><p class="section-kicker">BUILT AROUND YOUR PREPARATION</p><h2>A focused workflow from passage to result.</h2><p>Every part of the practice experience has a clear purpose.</p></div></div>
 <div class="feature-grid"><article class="feature-card"><span class="feature-icon">01</span><h3>Select your exam</h3><p>Choose a configured profile with its own language, keyboard and evaluation requirements.</p></article>
 <article class="feature-card"><span class="feature-icon">02</span><h3>Practise with purpose</h3><p>Open a published passage and begin a timed attempt with the selected profile's rules applied.</p></article>
 <article class="feature-card"><span class="feature-icon">03</span><h3>Review your result</h3><p>Inspect speed, accuracy, errors and qualification gates after the attempt is evaluated.</p></article></div></div></section></main>`+footer();}
function cataloguePage(){return nav("exams")+`<main class="page-shell"><section class="catalogue-hero"><div class="container"><div class="breadcrumb"><a href="${ROOT}">Home</a>　/　Examinations</div><p class="eyebrow">EXAMINATION DIRECTORY</p><h1>Find your examination.</h1><p>Choose a recruiting body, then expand its category to view the active typing profiles.</p></div></section>
 <section class="section"><div class="container"><div class="catalogue-tools"><label class="search-field"><span aria-hidden="true">⌕</span><input id="exam-search" type="search" placeholder="Search exam, post or language…" autocomplete="off" aria-label="Search examination profiles"></label><span id="exam-count" class="notice">Loading profiles…</span></div><div id="family-filters" class="filter-row" aria-label="Filter by examination category"></div><div id="catalogue-categories" class="category-list"><div class="notice">Loading configured examination profiles…</div></div><p id="catalogue-warning" class="notice" hidden></p></div></section></main>`+footer();}
function detailPage(exam){const group=getGroup(exam.code);const cfg=exam.native_exam_config||exam.aiims_cre_config||exam.ahc_typing_config||exam.delhi_police_hcm_config||exam.up_police_typing_config||{};
 const duration=Number(cfg.duration_seconds||exam.duration_minutes*60||0);const minutes=duration?Math.round(duration/60):null;
 const speed=cfg.minimum_net_wpm??cfg.minimumWpm??exam.passing_wpm??null;
 const keyboard=cfg.defaultKeyboard||cfg.default_keyboard||cfg.keyboard_options?.join(", ")||exam.keyboard||"Profile-defined";
 const language=exam.language||cfg.language||"Not specified";
 const mode=cfg.inputMode||cfg.input_mode||exam.input_mode||"Profile-defined";
 const title=exam.name||exam.code;
 return nav("exams")+`<main class="page-shell"><section class="catalogue-hero"><div class="container"><div class="breadcrumb"><a href="${ROOT}">Home</a>　/　<a href="${ROOT}/exams">Examinations</a>　/　${esc(title)}</div><p class="eyebrow">${esc(group?.name||"EXAMINATION PROFILE")}</p><h1>${esc(title)}</h1><p>${esc(exam.description||"Review the configured practice requirements for this examination profile.")}</p></div></section>
 <section class="section"><div class="container"><div class="feature-grid">
 <article class="feature-card">${group?'<span class="feature-icon">'+esc(group.name.slice(0,3))+'</span>':""}<h3>Profile details</h3><p>Code: <strong>${esc(exam.code)}</strong><br>Language: <strong>${esc(language)}</strong></p></article>
 <article class="feature-card"><span class="feature-icon">◷</span><h3>Test duration</h3><p>${minutes?esc(minutes+" minutes"):"Defined by the active profile configuration"}<br>Qualifying speed: <strong>${speed===null?"Profile-specific":esc(speed+" WPM")}</strong></p></article>
 <article class="feature-card"><span class="feature-icon">⌨</span><h3>Typing setup</h3><p>Keyboard: <strong>${esc(keyboard)}</strong><br>Display mode: <strong>${esc(mode)}</strong></p></article>
 </div><div id="exam-start-feedback" class="notice" data-kind="error" hidden style="margin-top:14px"></div><div style="margin-top:22px" class="notice">Practice requirements are taken from the active profile configuration. Qualification rules and any special scoring conditions are applied by the server when the attempt is evaluated.</div>
 <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:22px"><button class="button button-primary" id="start-profile" type="button">Start timed practice →</button><a class="button button-outline" href="${ROOT}/exams">Back to examinations</a></div></div></section></main>`+footer();}
function bindExamStart(exam){
 const button=document.getElementById("start-profile");if(!button)return;
 button.addEventListener("click",async()=>{
  if(!readStudentToken()){location.assign(ROOT+"/login?redirect="+encodeURIComponent(ROOT+"/exams/"+exam.code));return;}
  button.disabled=true;button.textContent="Preparing your exam workspace…";
  try{const result=await api("/api/student/profiles/ensure",{method:"POST",body:JSON.stringify({examId:Number(exam.id)})});const profileId=Number(result.profile?.id);if(!Number.isSafeInteger(profileId)||profileId<=0)throw new Error("The examination profile could not be prepared.");location.assign(ROOT+"/passages?profileId="+profileId);}
  catch(error){button.disabled=false;button.textContent="Start timed practice →";const notice=document.getElementById("exam-start-feedback");if(notice){notice.hidden=false;notice.textContent=error.message;}}
 });
}
async function render(){
 if(route==="/"||route===""){app.innerHTML=homePage();await loadHome();return;}
 if(route==="/login"||route==="/admin/login"){const admin=route==="/admin/login";app.innerHTML=renderLoginPage(admin)+footer();bindAuthPage(admin?"admin-login":"login");return;}
 if(route==="/register"){app.innerHTML=renderRegisterPage()+footer();bindAuthPage("register");return;}
 if(route==="/forgot-password"){app.innerHTML=renderForgotPasswordPage()+footer();bindAuthPage("forgot");return;}
 if(route==="/reset-password"){app.innerHTML=renderResetPasswordPage()+footer();bindAuthPage("reset");return;}
 if(route==="/exams"){app.innerHTML=cataloguePage();await loadCatalogue();return;}
 if(route==="/dashboard"){await renderDashboard();return;}
 if(route==="/passages"){await renderPassages();return;}
 if(route==="/results"){await renderResults();return;}
 const resultMatch=route.match(/^\/results\/(\d+)$/);
 if(resultMatch){await renderResultDetail(Number(resultMatch[1]));return;}
 if(route==="/analytics"){await renderAnalytics();return;}
 if(route==="/profile"){await renderProfile();return;}
 if(route==="/admin"||route.startsWith("/admin/")){await renderAdmin(route);return;}
 if(route==="/practice"){location.replace(ROOT+"/exams");return;}
 const testMatch=route.match(/^\/test\/(\d+)\/(\d+)$/);
 if(testMatch){await renderTest(Number(testMatch[1]),Number(testMatch[2]));return;}
 const match=route.match(/^\/exams\/([^/]+)$/);
 if(match){app.innerHTML="<div class=\"state-screen\">Loading examination profile…</div>";try{const data=await getExam(decodeURIComponent(match[1]));if(!data.exam)throw new Error("Examination profile not found.");app.innerHTML=detailPage(data.exam);bindExamStart(data.exam);}catch(e){app.innerHTML=nav("exams")+"<main class=\"container section\"><div class=\"notice\" data-kind=\"error\">"+esc(e.message)+"</div><p><a class=\"button button-outline\" href=\""+ROOT+"/exams\">Back to examinations</a></p></main>"+footer();}return;}
 app.innerHTML=nav()+"<main class=\"container section\"><div class=\"notice\">This section is not yet part of the verified replacement experience. The existing live page remains available.</div><p><a class=\"button button-outline\" href=\""+ROOT+"\">Return to new homepage</a></p></main>"+footer();
}
let cachedProfiles=[];
async function loadHome(){const target=document.getElementById("home-categories");try{const data=await getExams();cachedProfiles=data.exams||[];const recognized=cachedProfiles.filter(p=>!["AIIMS","AHC","CAPF","DELHI_POLICE","SSC","RRB_NTPC","UP_POLICE"].some(prefix=>String(p.code).startsWith(prefix+"_")));target.innerHTML=renderCategories(cachedProfiles,{base:ROOT});if(recognized.length)console.warn("Profiles outside the seven approved families were omitted from the public catalogue.",recognized.map(p=>p.code));}catch(e){target.innerHTML='<div class="notice" data-kind="error">Examination profiles could not be loaded. '+esc(e.message)+'</div>';}}
async function loadCatalogue(){const root=document.getElementById("catalogue-categories"),search=document.getElementById("exam-search"),count=document.getElementById("exam-count"),filters=document.getElementById("family-filters"),warning=document.getElementById("catalogue-warning");try{const data=await getExams();cachedProfiles=data.exams||[];const unsupported=cachedProfiles.filter(p=>!["AIIMS","AHC","CAPF","DELHI_POLICE","SSC","RRB_NTPC","UP_POLICE"].some(prefix=>String(p.code).startsWith(prefix+"_")));const state={q:"",family:"all"};function update(){const shown=cachedProfiles.filter(p=>(!state.q||[p.name,p.code,p.language].join(" ").toLowerCase().includes(state.q))&&(state.family==="all"||String(p.code).startsWith(state.family+"_")));count.textContent=shown.length+" configured profile"+(shown.length===1?"":"s");root.innerHTML=renderCategories(shown,{base:ROOT,query:state.q,family:state.family});filters.innerHTML=renderFamilyFilters(cachedProfiles,state.family);filters.querySelectorAll("[data-family-filter]").forEach(btn=>btn.addEventListener("click",()=>{state.family=btn.dataset.familyFilter;update();}));}
 search.addEventListener("input",()=>{state.q=search.value.trim().toLowerCase();update();});update();if(unsupported.length){warning.hidden=false;warning.textContent=unsupported.length+" active record(s) are not part of the approved seven-family catalogue and are intentionally not displayed. Review them in the administrator profile reconciliation workflow.";}}
 catch(e){count.textContent="Catalogue unavailable";root.innerHTML='<div class="notice" data-kind="error">Could not load configured examinations. '+esc(e.message)+'</div>';}}
document.addEventListener("click",event=>{const toggle=event.target.closest("[data-menu-toggle]");if(toggle){const nav=document.querySelector("[data-main-nav]");const open=!nav.classList.contains("is-open");nav.classList.toggle("is-open",open);toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?"Close navigation":"Open navigation");}});
render();
