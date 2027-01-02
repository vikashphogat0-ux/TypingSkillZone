import {api,getExams,getExam,readStudentToken,clearStudentSession} from "./api.js";
import {renderCategories,renderFamilyFilters,getGroup,escapeHtml} from "./catalogue.js?v=20270102-r27";

const currentPath=typeof location!=="undefined"?location.pathname:"/rebuild";
const ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
const app=typeof document!=="undefined"?document.getElementById("app"):null;
const path=currentPath.replace(/\/$/,"")||ROOT||"/";
const route=ROOT&&(path===ROOT||path.startsWith(ROOT+"/"))?path.slice(ROOT.length)||"/":path;
const esc=escapeHtml;
const promoBar=()=>{try{if(localStorage.getItem('tsz_promo_dismissed')==='1')return'';}catch{}return`<div class="promo-bar" role="region" aria-label="Launch offer"><a class="promo-bar-link" href="${ROOT}/pricing">\u{1F389} Launch Offer: 7-Day Free Full Access Demo for Every New User + Up to 75% Off Annual Pass (\u20B950/mo) \u2192 View Offers</a><button class="promo-bar-close" type="button" aria-label="Dismiss announcement" data-promo-dismiss>\u00D7</button></div>`;};const nav=(active="")=>`${promoBar()}<header class="site-header"><div class="container header-inner">
 <a class="brand" href="${ROOT||'/'}" aria-label="TypingSkillZone home"><img class="brand-logo" src="/icons/brand/Typing_Skill_Zone_Profile_Logo_800x800.jpg" alt="TypingSkillZone" width="36" height="36"><span class="brand-name">TypingSkill<span>Zone</span></span></a>
 <button class="menu-toggle" type="button" aria-label="Open navigation" aria-expanded="false" data-menu-toggle>☰</button>
 <nav class="main-nav" data-main-nav aria-label="Main navigation">
  <a href="${ROOT||'/'}" ${active==="home"?'aria-current="page"':""}>Home</a><a href="${ROOT}/learn" ${active==="learn"?'aria-current="page"':""}>Learn</a><a href="${ROOT}/exams" ${active==="exams"?'aria-current="page"':""}>Examinations</a>
  <a href="${ROOT}/practice">Practice</a><a href="${ROOT}/passages">Passage library</a>
  <a href="${ROOT}/pricing" ${active==="pricing"?'aria-current="page"':""}>Pricing</a><a href="${ROOT}/about">About</a>
 </nav>
 <div class="header-actions" data-header-actions><a class="button button-quiet" href="${ROOT}/login?redirect=${encodeURIComponent(ROOT + "/dashboard")}">Sign in</a><a class="button button-primary" href="${ROOT}/register">Create free account</a></div>
 </div></header>`;
const footer=()=>`<footer class="site-footer"><div class="container"><div class="footer-main">
 <div class="footer-brand"><a class="brand" href="${ROOT||'/'}"><img class="brand-logo" src="/icons/brand/Typing_Skill_Zone_Profile_Logo_800x800.jpg" alt="TypingSkillZone" width="36" height="36"><span class="brand-name">TypingSkill<span>Zone</span></span></a><p>Focused, exam-specific typing practice for government recruitment examinations. Practise with clear rules, structured passages and meaningful result review.</p></div>
 <div class="footer-group"><h3>Platform</h3><a href="${ROOT||'/'}">Home</a><a href="${ROOT}/learn">Touch typing lessons</a><a href="${ROOT}/exams">Examinations</a><a href="${ROOT}/practice">Timed practice</a><a href="${ROOT}/passages">Passage library</a></div>
 <div class="footer-group"><h3>Account</h3><a href="${ROOT}/login">Student sign in</a><a href="${ROOT}/register">Create account</a><a href="${ROOT}/admin/login">Administrator sign in</a></div>
 <div class="footer-group"><h3>Information</h3><a href="${ROOT}/about">About</a><a href="${ROOT}/contact">Contact</a><a href="${ROOT}/privacy">Privacy</a><a href="${ROOT}/terms">Terms</a></div><div class="footer-group"><h3>Community</h3><a href="https://www.youtube.com/@typingskillzone" target="_blank" rel="noopener noreferrer">YouTube</a><a href="https://t.me/typingskillzone" target="_blank" rel="noopener noreferrer">Telegram</a></div>
 </div><div class="footer-bottom"><span>© ${new Date().getFullYear()} TypingSkillZone</span><span>Independent examination practice platform</span></div></div></footer>`;
const preview=()=>`<div class="hero-preview" aria-label="Illustration of a timed typing session"><div class="preview-window">
 <div class="preview-top"><span class="preview-dots"><i></i><i></i><i></i></span><span>EXAM SIMULATION PREVIEW</span><span style="color:#147A4A">READY</span></div>
 <div class="preview-body"><div class="preview-profile"><span class="preview-emblem">SSC</span><span><strong>SSC CHSL · English</strong><small>Configured examination profile</small></span></div>
 <span class="preview-label">PASSAGE REFERENCE</span><div class="preview-passage">The development of public institutions requires careful planning, consistent administration and a clear understanding of the responsibilities assigned to every department. <mark>Accuracy</mark> and steady practice help candidates prepare for a formal typing assessment.</div>
 <span class="preview-label">TYPING WORKSPACE</span><div class="preview-input">The development of public institutions requires careful<span class="preview-caret"></span></div>
 <div class="preview-status"><span>◷ Timed attempt</span><span>Rules applied by selected profile</span></div></div></div></div>`;
function renderInfoPage(route){
 const pages={
  '/about':{eyebrow:'ABOUT TYPINGSKILLZONE',title:'Prepare with purpose. Practise with precision.',intro:'TypingSkillZone is an independent practice platform for candidates preparing for government typing and skill examinations. It brings examination profiles, structured passages and post-session performance review into one focused workspace.',sections:[
   ['Exam-specific configuration','Practice settings are attached to the selected examination profile, including language, keyboard behaviour, duration and evaluation mode where supported.'],
   ['Organised passage practice','Passages are organised by examination and use supported layouts such as continuous, paragraph and tabbed formats.'],
   ['Performance review','Review recorded speed, accuracy and errors after a session, then use saved history to guide future practice.'],
   ['English and Hindi workflows','Language and keyboard options are displayed according to the configuration stored for each examination.']
  ],note:'TypingSkillZone is an independent practice platform. It is not operated by, endorsed by or affiliated with any government department or recruiting authority.'},
  '/contact':{eyebrow:'SUPPORT',title:'Contact support',intro:'For help with account access, email verification, practice sessions or platform issues, contact our support mailbox.',sections:[
   ['Email support','<a href="mailto:support@typingskillzone.in">support@typingskillzone.in</a><p>Include the page you were using and a short description of the problem. Do not include your password, authentication token or payment credentials in an email.</p>'],
   ['Account security','For an account-related request, write from the email address linked to your TypingSkillZone account so support can verify ownership.']
  ]},
  '/privacy':{eyebrow:'LEGAL',title:'Privacy policy',intro:'This page explains the account and practice information TypingSkillZone uses to operate the service. Last updated: 6 December 2026.',sections:[
   ['Information stored','When you create and use an account, the service may store your name, email address, a password hash, selected examination profiles, practice-session details and submitted result metrics. Passwords are stored as derived hashes, not as plain text.'],
   ['How information is used','Account information is used to authenticate you, manage examination profiles, record practice activity and display results associated with your account. Email addresses are used for account verification and password-reset messages.'],
   ['Service providers','The current service uses Cloudflare infrastructure for hosting and database operations and Resend for transactional account emails. These providers process information needed to deliver those functions.'],
   ['Browser storage and account security','After sign-in, an authentication token and limited account display information are stored in your browser local storage so protected pages can recognise your session. Sign out on shared devices and do not share your account token or password.'],
   ['Your requests','For a request to access, correct or delete account information, contact <a href="mailto:support@typingskillzone.in">support@typingskillzone.in</a> from your registered email address. Support will review the request and verify account ownership before taking action.'],
   ['Children and third-party links','TypingSkillZone is intended for people preparing for recruitment examinations. Links to external examination authorities or service providers are outside this site’s control; review their privacy notices when using them.'],
   ['Policy updates','This notice may be updated as the service changes. Material changes will be reflected on this page with a revised update date. For questions, contact the support email above.']
  ]},
  '/terms':{eyebrow:'LEGAL',title:'Terms of use',intro:'These terms describe the basic conditions for using TypingSkillZone. Last updated: 2 January 2027.',sections:[
   ['Purpose of the service','TypingSkillZone provides practice tools and learning resources for people preparing for typing and skill tests associated with recruitment examinations. It is an independent practice platform and is not operated by, endorsed by or affiliated with any government department, recruitment commission, police force, railway or court.'],
   ['Exam information','Examination profiles and practice requirements are configurations intended to help structure preparation. They may not cover every current notification, local rule or later amendment. You are responsible for checking the latest requirements published by the relevant recruiting authority before relying on them.'],
   ['Account responsibilities','Provide accurate account details, keep your password confidential and use your own account. You are responsible for activity performed using your credentials. Notify support if you believe your account has been accessed without permission.'],
   ['Acceptable use','Do not attempt to access another person’s account or private results; disrupt, overload, probe or interfere with the service or its security controls; upload unlawful, harmful or infringing material; or misrepresent TypingSkillZone as an official recruitment authority or guarantee of selection.'],
   ['Practice results','Typing results are generated for learning and preparation. They are not official recruitment results and do not guarantee that you will qualify for or be selected in an examination. The recruiting authority’s own test and result are authoritative.'],
   ['Availability and changes','Features, exam profiles and practice material may change as the service is maintained. Some features may be unavailable while they are being developed or repaired. We do not promise uninterrupted access or that every examination profile will always be available.'],
   ['Contact','For questions about these terms or the service, contact <a href="mailto:support@typingskillzone.in">support@typingskillzone.in</a>.'], ['Cancellation & Refund Policy','Subscriptions are one-time passes for the selected billing period (Monthly, Quarterly, or Annual) and do not auto-renew. Because full access to exam-specific practice passages is unlocked immediately after payment, completed purchases are generally non-refundable. If you experience a duplicate charge, payment debit without plan activation, or a verified technical issue within 7 days of purchase, email <a href="mailto:support@typingskillzone.in">support@typingskillzone.in</a> with your payment ID and registered email for review. Approved refunds are processed back to the original payment method within 5–7 business days.']
  ]},
  '/resources':{eyebrow:'PREPARATION GUIDE',title:'Typing practice resources',intro:'Use these general preparation notes alongside the instructions and configuration of the specific examination you are preparing for.',sections:[
   ['Practice guidelines','Prioritise accuracy and a steady rhythm before increasing speed. Practise with passages of a length and format comparable to your selected test. Use the same keyboard layout and input method that your exam profile requires. Review errors after each session and focus practice on recurring patterns. Use a physical keyboard and a desktop or laptop for realistic typing practice.'],
   ['Keyboard layouts','Choose a language and keyboard layout that match the available options in your examination profile. English profiles commonly use QWERTY. Hindi profiles may use layouts such as Inscript or a Remington variant where the profile supports them. Confirm the exact layout and input method from your current official examination instructions.'],
   ['Frequently asked questions','<strong>Why should I select an exam profile?</strong><p>The selected profile determines which language, keyboard layout and examination settings are used in the practice flow where supported.</p><strong>Can a practice result guarantee qualification?</strong><p>No. Practice results are for preparation only. The recruiting authority conducts and evaluates its own examination.</p><strong>What if my examination is not listed?</strong><p>Contact <a href="mailto:support@typingskillzone.in">support@typingskillzone.in</a> and mention the examination name and language.</p>']
  ]}
 };
 const page=pages[route]||pages['/resources'];
 const resourceAnchors={'Practice guidelines':'guidelines','Keyboard layouts':'keyboard-layouts','Frequently asked questions':'faq'};
 const sections=page.sections.map((item,index)=>'<article class="info-card"'+(route==='/resources'&&resourceAnchors[item[0]]?' id="'+resourceAnchors[item[0]]+'"':'')+'><span class="info-card-index">'+String(index+1).padStart(2,'0')+'</span><div><h2>'+esc(item[0])+'</h2><div class="info-card-copy">'+item[1]+'</div></div></article>').join('');
 const faqLink=route==='/resources'?'<a class="button button-outline" href="'+ROOT+'/exams">Explore exam profiles</a>':'';
 app.innerHTML=nav()+'<main class="info-page"><div class="info-shell"><p class="section-kicker">'+esc(page.eyebrow)+'</p><h1>'+esc(page.title)+'</h1><p class="info-intro">'+esc(page.intro)+'</p><div class="info-sections">'+sections+'</div>'+(page.note?'<p class="info-note">'+esc(page.note)+'</p>':'')+faqLink+'</div></main>'+footer();
}
function homePage(){return nav("home")+`<main><section class="hero"><div class="container hero-grid"><div>
 <p class="eyebrow">GOVERNMENT EXAM TYPING PRACTICE</p><h1>Prepare with purpose. <em>Type with confidence.</em></h1>
 <p class="hero-copy">Practise for government typing and data-entry examinations with profile-specific rules, organised passages and clear performance review—built around the exam you are preparing for.</p>
 <div class="hero-actions"><a class="button button-primary" href="${ROOT}/exams">Explore examinations <span aria-hidden="true">→</span></a><a class="button button-light" href="${ROOT}/register">Create your account</a></div>
 <div class="hero-proof"><span><i class="proof-check">✓</i> English & Hindi</span><span><i class="proof-check">✓</i> Exam-specific rules</span><span><i class="proof-check">✓</i> Detailed result review</span></div>
 </div>${preview()}</div></section>
 <section class="trust-strip"><div class="container trust-grid">
 <div class="trust-item"><span class="trust-icon">⌨</span><span><strong>Exam-specific practice</strong><small>Configured timing and input rules</small></span></div>
 <div class="trust-item"><span class="trust-icon">▤</span><span><strong>Structured passage library</strong><small>Browse material by examination</small></span></div>
 <div class="trust-item"><span class="trust-icon">↗</span><span><strong>Meaningful performance review</strong><small>Understand speed, accuracy and errors</small></span></div>
 </div></section>
 <section class="section"><div class="container"><div class="section-heading"><div><p class="section-kicker">FIND YOUR EXAM</p><h2>Choose your examination category.</h2><p>Start with the recruiting body. Expand a category to see only its configured typing profiles.</p></div><a class="text-link" href="${ROOT}/exams">View all examinations →</a></div>
 <div id="home-categories" class="category-list"><div class="notice">Loading configured examination profiles…</div></div></div></section><section class="section" id="home-leaderboard-section"><div class="container"><div class="section-heading"><div><p class="section-kicker">EXAM-PROFILE LEADERBOARD</p><h2>Top performers by exam profile.</h2><p>Best single attempt per learner showing Net WPM and Accuracy %.</p></div><div><label class="config-field" style="min-width:220px">Exam profile<select id="home-leaderboard-exam" data-home-leaderboard-exam><option value="">Loading profiles…</option></select></label></div></div><div id="home-leaderboard-wrap"><div class="notice">Loading leaderboard…</div></div></div></section>
 <section class="section section-white"><div class="container"><div class="section-heading"><div><p class="section-kicker">BUILT AROUND YOUR PREPARATION</p><h2>A focused workflow from passage to result.</h2><p>Every part of the practice experience has a clear purpose.</p></div></div>
 <div class="feature-grid"><article class="feature-card"><span class="feature-icon">01</span><h3>Select your exam</h3><p>Choose a configured profile with its own language, keyboard and evaluation requirements.</p></article>
 <article class="feature-card"><span class="feature-icon">02</span><h3>Practise with purpose</h3><p>Open a published passage and begin a timed attempt with the selected profile's rules applied.</p></article>
 <article class="feature-card"><span class="feature-icon">03</span><h3>Review your result</h3><p>Inspect speed, accuracy, errors and qualification gates after the attempt is evaluated.</p></article></div></div></section><section class="community-band" aria-label="Community and platform statistics"><div class="container community-band-inner"><div><p class="community-kicker">TRUSTED PREPARATION PLATFORM</p><h2>Built for real exam accuracy.</h2><p>Practise daily with structured government-exam passages and join fellow aspirants on Telegram and YouTube.</p><div class="community-stats"><div class="community-stat"><strong data-count-to="41">41</strong><span>Exam Profiles</span></div><div class="community-stat"><strong data-count-to="492">492</strong><span>Daily Passages</span></div><div class="community-stat"><strong data-count-to="100" data-count-suffix="%">100%</strong><span>Free Touch Typing</span></div></div></div><div class="community-actions"><a class="community-btn community-btn-primary" href="https://t.me/typingskillzone" target="_blank" rel="noopener noreferrer">Join Telegram</a><a class="community-btn" href="https://www.youtube.com/@typingskillzone" target="_blank" rel="noopener noreferrer">Watch on YouTube</a></div></div></section></main>`+footer();}
function cataloguePage(){return nav("exams")+`<main class="page-shell"><section class="catalogue-hero"><div class="container"><div class="breadcrumb"><a href="${ROOT||'/'}">Home</a>　/　Examinations</div><p class="eyebrow">EXAMINATION DIRECTORY</p><h1>Find your examination.</h1><p>Choose a recruiting body, then expand its category to view the active typing profiles.</p></div></section>
 <section class="section"><div class="container"><div class="catalogue-tools"><label class="search-field"><span aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg></span><input id="exam-search" type="search" placeholder="Search exam, post or language…" autocomplete="off" aria-label="Search examination profiles"></label><span id="exam-count" class="notice">Loading profiles…</span></div><div id="family-filters" class="filter-row" aria-label="Filter by examination category"></div><div id="catalogue-categories" class="category-list"><div class="notice">Loading configured examination profiles…</div></div><p id="catalogue-warning" class="notice" hidden></p></div></section></main>`+footer();}
function detailPage(exam,options={}){
 const group=getGroup(exam.code),cfg=exam.native_exam_config||exam.aiims_cre_config||exam.ahc_typing_config||exam.delhi_police_hcm_config||exam.up_police_typing_config||{};
 const duration=Number(cfg.duration_seconds||exam.duration_minutes*60||0),minutes=duration?Math.round(duration/60):null;
 const speed=cfg.minimum_net_wpm??cfg.minimumWpm??exam.passing_wpm??null;
 const keyboard=cfg.defaultKeyboard||cfg.default_keyboard||cfg.keyboard_options?.join(", ")||exam.keyboard||"Profile-defined";
 const language=exam.language||cfg.language||"Not specified",mode=cfg.inputMode||cfg.input_mode||exam.input_mode||"Profile-defined";
 const title=exam.name||exam.code,passages=options.passages||[],profileId=Number(options.profileId)||null;
 const passageCards=passages.map(p=>'<article class="exam-passage-card"><span class="passage-number">'+String(p.passage_number||1).padStart(2,'0')+'</span><div class="exam-passage-copy"><h3>'+esc(p.title||'Passage '+p.passage_number)+'</h3><p>'+Number(p.word_count||p.passage_word_count||0).toLocaleString('en-IN')+' words · '+esc(p.format||'Profile format')+' · '+esc(p.difficulty||'Standard')+'</p></div><button class="button button-primary button-small" type="button" data-start-passage="'+Number(p.id)+'">Start timed test →</button></article>').join('');
 const passageSection=options.loading?'<div class="passage-library-state">Preparing your exam profile and loading published passages…</div>':!readStudentToken()?'<div class="passage-library-state"><h3>Sign in to view your passage library</h3><p>Your selected exam profile and practice history will be kept with your account.</p><a class="button button-primary" href="'+ROOT+'/login?redirect='+encodeURIComponent(ROOT+'/exams/'+exam.code)+'">Sign in to continue →</a></div>':options.error?'<div class="notice" data-kind="error">'+esc(options.error)+'</div>':passages.length?'<div class="exam-passage-list">'+passageCards+'</div>':'<div class="passage-library-state"><h3>No published passages are available yet</h3><p>The exam profile is ready, but its published passage library is currently empty. Please check again later.</p></div>';
 const passageCountLabel=options.loading?'Loading…':!readStudentToken()?'Sign in to view':passages.length+' available';
 const primaryAction=passages.length&&profileId?'<button class="button button-primary" id="start-profile" type="button">Start first passage →</button>':!readStudentToken()?'<button class="button button-primary" id="start-profile" type="button">Sign in to view passages →</button>':'<button class="button button-primary" id="start-profile" type="button" disabled>Passages not available</button>';
 return nav("exams")+'<main class="page-shell"><section class="catalogue-hero"><div class="container"><div class="breadcrumb"><a href="'+(ROOT||'/')+'">Home</a>　/　<a href="'+ROOT+'/exams">Examinations</a>　/　'+esc(title)+'</div><p class="eyebrow">'+esc(group?.name||"EXAMINATION PROFILE")+'</p><h1>'+esc(title)+'</h1><p>'+esc(exam.description||"Review the configured practice requirements and published passages for this examination profile.")+'</p></div></section><section class="section"><div class="container"><div class="feature-grid"><article class="feature-card"><span class="feature-icon">EX</span><h3>Profile details</h3><p>Code: <strong>'+esc(exam.code)+'</strong><br>Language: <strong>'+esc(language)+'</strong></p></article><article class="feature-card"><span class="feature-icon">◷</span><h3>Test duration</h3><p>'+(minutes?esc(minutes+" minutes"):"Defined by the active profile configuration")+'<br>Qualifying speed: <strong>'+(speed===null?"Profile-specific":esc(speed+" WPM"))+'</strong></p></article><article class="feature-card"><span class="feature-icon">⌨</span><h3>Typing setup</h3><p>Keyboard: <strong>'+esc(keyboard)+'</strong><br>Display mode: <strong>'+esc(mode)+'</strong></p></article></div><div id="exam-start-feedback" class="notice" data-kind="error" hidden style="margin-top:14px"></div><div class="notice" style="margin-top:16px">Practice requirements are taken from the active profile configuration. Qualification rules and special scoring conditions are applied by the server when the attempt is evaluated.</div><div class="exam-passage-heading"><div><p class="section-kicker">PUBLISHED PASSAGES</p><h2>Choose your passage</h2><p>Passage selection opens the configured timed test directly. No additional mode-selection step is required.</p></div><span class="status-pill">'+esc(passageCountLabel)+'</span></div><div id="exam-passage-library">'+passageSection+'</div><div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:22px">'+primaryAction+'<a class="button button-outline" href="'+ROOT+'/exams">Back to examinations</a></div></div></section></main>'+footer();
}
async function renderExamDetail(exam){
 let options={loading:Boolean(readStudentToken())};
 app.innerHTML=detailPage(exam,options);
 if(readStudentToken()){
  try{const ensured=await api('/api/student/profiles/ensure',{method:'POST',body:JSON.stringify({examId:Number(exam.id)})});const profileId=Number(ensured.profile?.id);if(!Number.isSafeInteger(profileId)||profileId<=0)throw new Error('The examination profile could not be prepared.');const data=await api('/api/practice/passages?profileId='+profileId);options={profileId,profile:data.profile||{},passages:data.passages||[]};}
  catch(error){options={error:error?.message||"Something went wrong. Please try again.",passages:[]};}
 }
 app.innerHTML=detailPage(exam,options);bindExamStart(exam,options.profileId,options.passages||[]);if(readStudentToken()&&options.passages&&options.passages.length){const mountEl=document.getElementById('exam-passage-library');if(mountEl){let attemptedIds=new Set();try{const res=await api('/api/results?limit=100');const rows=Array.isArray(res?.results)?res.results:[];for(const r of rows){const pid=Number(r?.passage_id);if(Number.isSafeInteger(pid)&&pid>0&&(!options.profileId||Number(r?.profile_id)===Number(options.profileId)))attemptedIds.add(pid);}}catch(_){}try{const {mountPassageLibrary}=await import('./student.js?v=20270102-r27');mountPassageLibrary(mountEl,{profile:{...(options.profile||{}),id:options.profileId,exam_code:exam.code,exam_name:exam.name,exam_language:exam.language},passages:options.passages,attemptedIds});}catch(_){}}}
}
function bindExamStart(exam,profileId,passages=[]){
 const button=document.getElementById('start-profile');
 if(button)button.addEventListener('click',()=>{if(!readStudentToken()){location.assign(ROOT+'/login?redirect='+encodeURIComponent(ROOT+'/exams/'+exam.code));return;}if(profileId&&passages.length){location.assign(ROOT+'/test/'+profileId+'/'+passages[0].id);return;}document.getElementById('exam-passage-library')?.scrollIntoView({behavior:'smooth',block:'start'});});
 document.querySelectorAll('[data-start-passage]').forEach(button=>button.addEventListener('click',()=>{if(!profileId)return;const passageId=Number(button.dataset.startPassage);if(Number.isSafeInteger(passageId)&&passageId>0)location.assign(ROOT+'/test/'+profileId+'/'+passageId);}));
}
let adminStylesheetPromise;
function ensureAdminStylesheet(){
 if(adminStylesheetPromise)return adminStylesheetPromise;
 const existing=document.querySelector('link[data-admin-stylesheet]');
 if(existing)return Promise.resolve();
 adminStylesheetPromise=new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href='/frontend/styles/admin.css?v=20270102-r27';
  link.dataset.adminStylesheet='true';
  link.onload=resolve;
  link.onerror=()=>{link.remove();adminStylesheetPromise=null;reject(new Error('Administrator workspace styles could not be loaded.'));};
  document.head.append(link);
 });
 return adminStylesheetPromise;
}
function setPageMeta(title,description){if(typeof document==="undefined")return;const clean=String(title||"").replace(/\s*[—|-]\s*Typing Skill Zone\s*$/i,"").replace(/^Typing Skill Zone\s*[—|-]\s*/i,"").trim();document.title=clean?(clean.includes("TypingSkillZone")?clean:clean+" — TypingSkillZone"):"TypingSkillZone";let meta=document.querySelector('meta[name="description"]');if(!meta&&document.head){meta=document.createElement("meta");meta.name="description";document.head.appendChild(meta);}if(meta&&description)meta.setAttribute("content",description);}

async function render(){if(!app)return;const _meta={"/":["Typing Skill Zone — Official Typing Test Practice","Prepare for Indian government typing skill tests with authentic exam interfaces and live evaluation."],"":["Typing Skill Zone — Official Typing Test Practice","Prepare for Indian government typing skill tests with authentic exam interfaces and live evaluation."],"/exams":["Examination Profiles — Typing Skill Zone","Browse configured typing examination profiles across SSC, RRB NTPC, AIIMS, CAPF, Delhi Police, AHC, and UP Police."],"/login":["Sign In — Typing Skill Zone","Sign in to your Typing Skill Zone student account to practice tests and view results."],"/admin/login":["Administrator Sign In — Typing Skill Zone","Sign in to the Typing Skill Zone administrator workspace."],"/dashboard":["Dashboard — Typing Skill Zone","View your active typing exam profiles, recent practice sessions, and progress summary."],"/passages":["Practice Passages — Typing Skill Zone","Browse and launch typing practice passages tailored to your selected exam profiles."],"/results":["Results — Typing Skill Zone","Review your completed typing test attempts, WPM scores, accuracy, and error breakdowns."],"/analytics":["Analytics — Typing Skill Zone","Track your typing speed, accuracy trends, and examination readiness over time."],"/profile":["Profile — Typing Skill Zone","Manage your student account details and typing test preferences on Typing Skill Zone."],"/admin":["Admin Workspace — Typing Skill Zone","Manage examination profiles, passages, students, and platform settings."]};if(_meta[route])setPageMeta(_meta[route][0],_meta[route][1]);else if(route.startsWith("/admin/"))setPageMeta(_meta["/admin"][0],_meta["/admin"][1]);else if(route.startsWith("/exams/")&&route.length>7)setPageMeta(decodeURIComponent(route.slice(7))+" Typing Test — Typing Skill Zone","Practice the configured typing skill test profile with exam-accurate rules and scoring.");
 if(route==="/"||route===""){app.innerHTML=homePage();await loadHome();return;}
 if(route==="/learn"){const {renderLearnPage}=await import("./learn.js");await renderLearnPage({nav,footer,root:ROOT});return;}if(['/about','/contact','/privacy','/terms','/resources','/faq'].includes(route)){renderInfoPage(route==='/faq'?'/resources':route);return;}
 if(route==="/login"||route==="/admin/login"){const {renderLoginPage,bindAuthPage}=await import("./auth.js");const admin=route==="/admin/login";app.innerHTML=renderLoginPage(admin)+footer();bindAuthPage(admin?"admin-login":"login");return;}
 if(route==="/register"){const {renderRegisterPage,bindAuthPage}=await import("./auth.js");app.innerHTML=renderRegisterPage()+footer();bindAuthPage("register");return;}
 if(route==="/forgot-password"){const {renderForgotPasswordPage,bindAuthPage}=await import("./auth.js");app.innerHTML=renderForgotPasswordPage()+footer();bindAuthPage("forgot");return;}
 if(route==="/reset-password"){const {renderResetPasswordPage,bindAuthPage}=await import("./auth.js");app.innerHTML=renderResetPasswordPage()+footer();bindAuthPage("reset");return;}
 if(route==="/pricing"||route==="/subscription"){const {renderPricingPage}=await import("./pricing.js?v=20270102-r27");await renderPricingPage({nav,footer,root:ROOT});return;} if(route==="/exams"){app.innerHTML=cataloguePage();await loadCatalogue();return;}
 if(route==="/dashboard"){const {renderDashboard}=await import("./student.js?v=20270102-r27");await renderDashboard();return;}
 if(route==="/passages"){const {renderPassages}=await import("./student.js?v=20270102-r27");await renderPassages();return;}
 if(route==="/results"){const {renderResults}=await import("./results.js?v=20270102-r27");await renderResults();return;}
 const resultMatch=route.match(/^\/results\/(\d+)$/);
 if(resultMatch){const {renderResultDetail}=await import("./results.js?v=20270102-r27");await renderResultDetail(Number(resultMatch[1]));return;}
 if(route==="/analytics"){const {renderAnalytics}=await import("./results.js?v=20270102-r27");await renderAnalytics();return;}
 if(route==="/profile"){const {renderProfile}=await import("./profile.js");await renderProfile();return;}
 if(route==="/admin"||route.startsWith("/admin/")){await ensureAdminStylesheet();const {renderAdmin}=await import("./admin.js?v=20270102-r27");await renderAdmin(route);return;}
 if(route==="/practice"){location.replace(ROOT+"/exams");return;}
 const testMatch=route.match(/^\/test\/(\d+)\/(\d+)$/);
 if(testMatch){const {renderTest}=await import("./test.js?v=20270102-r27");await renderTest(Number(testMatch[1]),Number(testMatch[2]));return;}
 const match=route.match(/^\/exams\/([^/]+)$/);
 if(match){app.innerHTML="<div class=\"state-screen\">Loading examination profile…</div>";try{const data=await getExam(decodeURIComponent(match[1]));if(!data.exam)throw new Error("Examination profile not found.");await renderExamDetail(data.exam);}catch(e){app.innerHTML=nav("exams")+"<main class=\"container section\"><div class=\"notice\" data-kind=\"error\">"+esc(e?.message||"Something went wrong. Please try again.")+"</div><p><a class=\"button button-outline\" href=\""+ROOT+"/exams\">Back to examinations</a></p></main>"+footer();}return;}
 app.innerHTML=nav()+"<main class=\"container section\"><div class=\"notice\">This section is not yet part of the verified replacement experience. The existing live page remains available.</div><p><a class=\"button button-outline\" href=\""+(ROOT||'/')+"\">Return to new homepage</a></p></main>"+footer();
}
let cachedProfiles=[];
async function loadHomeLeaderboard(examId=""){const select=document.querySelector("[data-home-leaderboard-exam]"),wrap=document.getElementById("home-leaderboard-wrap");if(!select||!wrap)return;try{const qs=examId?"?examId="+encodeURIComponent(examId)+"&limit=10":"?limit=10";const data=await api("/api/public/leaderboard"+qs);const profiles=data.profiles||[];if(!select.dataset.bound){select.innerHTML=profiles.map(p=>'<option value="'+esc(p.id)+'"'+(Number(p.id)===Number(data.examId)?" selected":"")+'>'+esc(p.name)+'</option>').join("")||'<option value="">No active profiles</option>';select.addEventListener("change",()=>loadHomeLeaderboard(select.value));select.dataset.bound="1";}else if(data.examId){select.value=String(data.examId);}const entries=data.entries||[];if(!entries.length){wrap.innerHTML='<div class="notice">No qualifying attempts recorded yet for '+esc(data.examName||"this exam profile")+'.</div>';return;}wrap.innerHTML='<div class="admin-table-wrap" style="overflow-x:auto"><table class="admin-table" style="width:100%;border-collapse:collapse"><thead><tr><th>Rank</th><th>Learner</th><th>Net WPM</th><th>Accuracy %</th><th>Date</th></tr></thead><tbody>'+entries.map((e,i)=>'<tr><td>'+esc(i+1)+'</td><td>'+esc(e.displayName||"Learner")+'</td><td>'+esc(e.netWpm!=null?Number(e.netWpm).toFixed(1):"—")+'</td><td>'+esc(e.accuracy!=null?Number(e.accuracy).toFixed(1)+"%":"—")+'</td><td>'+esc(e.createdAt?String(e.createdAt).slice(0,10):"—")+'</td></tr>').join("")+'</tbody></table></div>';}catch(e){wrap.innerHTML='<div class="notice" data-kind="error">Leaderboard could not be loaded. '+esc(e?.message||"Please try again.")+'</div>';}}async function loadHome(){loadHomeLeaderboard();const target=document.getElementById("home-categories");if(!target)return;try{const data=await getExams();cachedProfiles=data.exams||[];const unrecognized=cachedProfiles.filter(p=>!["AIIMS","AHC","CAPF","DELHI_POLICE","SSC","RRB_NTPC","UP_POLICE"].some(prefix=>String(p.code).startsWith(prefix+"_")));target.innerHTML=renderCategories(cachedProfiles,{base:ROOT});if(unrecognized.length)console.warn("Profiles outside the seven approved families were omitted from the public catalogue.",unrecognized.map(p=>p.code));}catch(e){target.innerHTML='<div class="notice" data-kind="error">Examination profiles could not be loaded. '+esc(e?.message||"Something went wrong. Please try again.")+'</div>';}}
async function loadCatalogue(){const root=document.getElementById("catalogue-categories"),search=document.getElementById("exam-search"),count=document.getElementById("exam-count"),filters=document.getElementById("family-filters"),warning=document.getElementById("catalogue-warning");if(!root||!count||!filters)return;try{const data=await getExams();cachedProfiles=data.exams||[];const approvedFamilies=["AIIMS","AHC","CAPF","DELHI_POLICE","SSC","RRB_NTPC","UP_POLICE"];const unsupported=cachedProfiles.filter(p=>!approvedFamilies.some(prefix=>String(p.code||"").startsWith(prefix+"_")));const approved=cachedProfiles.filter(p=>p.status==="active"&&approvedFamilies.some(prefix=>String(p.code||"").startsWith(prefix+"_")));const state={q:"",family:"all"};filters.addEventListener("click",event=>{const btn=event.target instanceof Element?event.target.closest("[data-family-filter]"):null;if(!btn)return;state.family=btn.dataset.familyFilter;update();});function update(){const shown=approved.filter(p=>(!state.q||[p.name,p.code,p.language].join(" ").toLowerCase().includes(state.q))&&(state.family==="all"||String(p.code||"").startsWith(state.family+"_")));count.textContent=shown.length+" configured profile"+(shown.length===1?"":"s");root.innerHTML=renderCategories(shown,{base:ROOT,query:state.q,family:state.family});filters.innerHTML=renderFamilyFilters(cachedProfiles,state.family);}
 search.addEventListener("input",()=>{state.q=search.value.trim().toLowerCase();update();});update();if(unsupported.length){warning.hidden=false;warning.textContent=unsupported.length+" active record(s) are not part of the approved seven-family catalogue and are intentionally not displayed. Review them in the administrator profile reconciliation workflow.";}}
 catch(e){count.textContent="Catalogue unavailable";root.innerHTML='<div class="notice" data-kind="error">Could not load configured examinations. '+esc(e?.message||"Something went wrong. Please try again.")+'</div>';}}
if(typeof document!=="undefined"){document.addEventListener("click",event=>{const promoClose=event.target instanceof Element?event.target.closest("[data-promo-dismiss]"):null;if(promoClose){try{localStorage.setItem('tsz_promo_dismissed','1');}catch{}const bar=promoClose.closest(".promo-bar");if(bar)bar.remove();return;}const headerLogout=event.target instanceof Element?event.target.closest("[data-header-logout]"):null;if(headerLogout){headerLogout.disabled=true;Promise.race([api("/api/auth/logout",{method:"POST",keepalive:true}),new Promise(r=>window.setTimeout(r,1200))]).catch(()=>{}).finally(()=>{clearStudentSession();location.assign(ROOT||"/");});return;}const toggle=event.target instanceof Element?event.target.closest("[data-menu-toggle]"):null;if(toggle){const nav=document.querySelector("[data-main-nav]");if(!nav)return;const open=!nav.classList.contains("is-open");nav.classList.toggle("is-open",open);toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?"Close navigation":"Open navigation");}});async function hydrateHeaderAuth(){const token=readStudentToken();if(!token)return;const nodes=document.querySelectorAll("[data-header-actions]");if(!nodes.length)return;let name="";try{name=localStorage.getItem("tsz_user_name")||localStorage.getItem("tsz_user_email")||"";}catch{}if(!name){try{const me=await api("/api/auth/me");name=me?.user?.name||me?.user?.email||me?.name||me?.email||"";}catch{return;}}if(!name)return;const markup='<span class="header-user-name">'+esc(name)+'</span><a class="button button-quiet" href="'+ROOT+'/dashboard">Dashboard</a><button class="button button-outline" type="button" data-header-logout>Sign out</button>';nodes.forEach(node=>{node.innerHTML=markup;});}render().then(()=>hydrateHeaderAuth()).catch(err=>console.error("Failed to render route:",err));}
if(typeof document!=="undefined"){document.addEventListener("keydown",event=>{if(event.key!=="Escape")return;const nav=document.querySelector("[data-main-nav].is-open");if(!nav)return;nav.classList.remove("is-open");const toggle=document.querySelector("[data-menu-toggle]");if(toggle){toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-label","Open navigation");}});}
if(typeof document!=="undefined"){document.addEventListener("toggle",event=>{const el=event.target;if(!(el instanceof HTMLDetailsElement)||!el.matches("details.category")||!el.open)return;const grid=el.closest(".category-grid");if(!grid)return;grid.querySelectorAll("details.category[open]").forEach(other=>{if(other!==el)other.open=false;});},true);}
(function initPremiumUX(){
  if(typeof document==="undefined")return;
  const applyTheme=mode=>{
    const next=mode==="dark"?"dark":"light";
    document.documentElement.dataset.theme=next;
    document.querySelectorAll("[data-theme-toggle]").forEach(btn=>{
      btn.textContent=next==="dark"?"\u2600\uFE0F":"\uD83C\uDF19";
      btn.setAttribute("aria-label",next==="dark"?"Switch to light theme":"Switch to dark theme");
      btn.setAttribute("aria-pressed",String(next==="dark"));
    });
  };
  let savedTheme="light";
  try{savedTheme=localStorage.getItem("tsz_theme")||"light";}catch{}
  applyTheme(savedTheme);

  const ensureThemeToggle=()=>{
    const mode=document.documentElement.dataset.theme==="dark"?"dark":"light";
    document.querySelectorAll("[data-header-actions], .header-actions").forEach(container=>{
      if(container.querySelector("[data-theme-toggle]"))return;
      const btn=document.createElement("button");
      btn.type="button";
      btn.className="theme-toggle";
      btn.setAttribute("data-theme-toggle","");
      btn.textContent=mode==="dark"?"\u2600\uFE0F":"\uD83C\uDF19";
      btn.setAttribute("aria-label",mode==="dark"?"Switch to light theme":"Switch to dark theme");
      btn.setAttribute("aria-pressed",String(mode==="dark"));
      container.appendChild(btn);
    });
  };

  if(!document.getElementById("scroll-progress")){
    const bar=document.createElement("div");
    bar.id="scroll-progress";
    bar.setAttribute("aria-hidden","true");
    document.body.appendChild(bar);
  }

  let backBtn=document.getElementById("back-to-top");
  if(!backBtn){
    backBtn=document.createElement("button");
    backBtn.id="back-to-top";
    backBtn.type="button";
    backBtn.setAttribute("aria-label","Back to top");
    backBtn.innerHTML="&#8593;";
    backBtn.addEventListener("click",()=>{
      const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({top:0,behavior:reduced?"auto":"smooth"});
    });
    document.body.appendChild(backBtn);
  }

  document.addEventListener("click",event=>{
    const toggle=event.target instanceof Element?event.target.closest("[data-theme-toggle]"):null;
    if(!toggle)return;
    const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
    try{localStorage.setItem("tsz_theme",next);}catch{}
    applyTheme(next);
  });

  let rafPending=false;
  const updateScrollUI=()=>{
    rafPending=false;
    const scrollY=window.scrollY||document.documentElement.scrollTop||0;
    const maxScroll=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
    const ratio=Math.min(1,Math.max(0,scrollY/maxScroll));
    const progress=document.getElementById("scroll-progress");
    if(progress)progress.style.transform="scaleX("+ratio.toFixed(4)+")";
    const header=document.querySelector(".site-header");
    if(header)header.classList.toggle("is-scrolled",scrollY>40);
    const topBtn=document.getElementById("back-to-top");
    if(topBtn)topBtn.classList.toggle("is-visible",scrollY>0.45*maxScroll);
  };
  window.addEventListener("scroll",()=>{
    if(rafPending)return;
    rafPending=true;
    window.requestAnimationFrame(updateScrollUI);
  },{passive:true});
  updateScrollUI();

  const reducedMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const observeReveals=()=>{
    const items=document.querySelectorAll(".reveal-on-scroll:not(.is-visible)");
    if(!items.length)return;
    if(reducedMotion||typeof IntersectionObserver==="undefined"){
      items.forEach(el=>el.classList.add("is-visible"));
      return;
    }
    const io=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    },{threshold:0.12});
    items.forEach(el=>io.observe(el));
  };

  ensureThemeToggle();
  observeReveals();applyKineticHero();observeCounters();
  function applyKineticHero(){if(reducedMotion)return;document.querySelectorAll(".hero h1").forEach(h1=>{if(h1.dataset.kineticDone)return;h1.dataset.kineticDone="1";let idx=0;const wrapNode=node=>{if(node.nodeType===3){const parts=node.textContent.split(/(\s+)/);const frag=document.createDocumentFragment();parts.forEach(part=>{if(!part)return;if(/^\s+$/.test(part)){frag.appendChild(document.createTextNode(part));}else{const span=document.createElement("span");span.className="kinetic-word";span.style.animationDelay=(idx++*80)+"ms";span.textContent=part;frag.appendChild(span);}});node.replaceWith(frag);}else if(node.nodeType===1&&node.tagName!=="BR"){Array.from(node.childNodes).forEach(wrapNode);}};Array.from(h1.childNodes).forEach(wrapNode);});}function observeCounters(){const els=document.querySelectorAll("[data-count-to]:not([data-count-done])");if(!els.length)return;const finish=el=>{el.dataset.countDone="1";const target=Number(el.dataset.countTo)||0;const suffix=el.dataset.countSuffix||"";el.textContent=target+suffix;};if(reducedMotion||typeof IntersectionObserver==="undefined"){els.forEach(finish);return;}const io=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(!entry.isIntersecting)return;const el=entry.target;if(el.dataset.countDone)return;el.dataset.countDone="1";io.unobserve(el);const target=Number(el.dataset.countTo)||0;const suffix=el.dataset.countSuffix||"";const duration=750;const start=performance.now();const step=now=>{const p=Math.min(1,(now-start)/duration);const eased=1-Math.pow(1-p,3);el.textContent=Math.round(target*eased)+suffix;if(p<1)requestAnimationFrame(step);};el.textContent="0"+suffix;requestAnimationFrame(step);});},{threshold:0.25});els.forEach(el=>io.observe(el));}if(typeof MutationObserver!=="undefined"){
    const mo=new MutationObserver(()=>{
      ensureThemeToggle();
      observeReveals();applyKineticHero();observeCounters();
    });
    mo.observe(document.body,{childList:true,subtree:true});
  }
})();
