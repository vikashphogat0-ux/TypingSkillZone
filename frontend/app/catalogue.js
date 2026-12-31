const ASSET="/icons/exam-logos/";
const GROUPS=[
 {id:"AIIMS",name:"AIIMS CRE",issuer:"All India Institute of Medical Sciences",description:"Common Recruitment Examination typing and data-entry profiles.",logo:"aiims-new-delhi.webp"},
 {id:"AHC",name:"Allahabad High Court",issuer:"High Court of Judicature at Allahabad",description:"RO/ARO, Computer Assistant, Junior Assistant and Stenographer profiles.",logo:"allahabad-high-court.webp"},
 {id:"CAPF",name:"CAPF HCM",issuer:"Central Armed Police Forces",description:"Force-specific and joint Head Constable Ministerial profiles.",multi:["bsf.webp","crpf.webp","cisf.webp","itbp.webp","ssb.webp","assam-rifles.webp"]},
 {id:"DELHI_POLICE",name:"Delhi Police HCM",issuer:"Delhi Police",description:"Head Constable (Ministerial) English and Hindi profiles.",logo:"delhi-police.webp"},
 {id:"SSC",name:"Staff Selection Commission",issuer:"SSC",description:"CHSL LDC/JSA, DEO and CGL DEST profiles.",logo:"ssc.webp"},
 {id:"RRB_NTPC",name:"Railway Recruitment Board",issuer:"RRB NTPC",description:"Graduate and undergraduate CBTST profiles.",logo:"railways.webp"},
 {id:"UP_POLICE",name:"Uttar Pradesh Police",issuer:"UP Police",description:"Computer Operator, SI Confidential, ASI Clerk and ASI Accountant profiles.",logo:"up-police.webp"}
];
export const familyForCode=code=>GROUPS.find(g=>String(code||"").toUpperCase().startsWith(g.id+"_"))?.id||null;
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const forceLogo=code=>{const c=String(code||"").toUpperCase();return c.includes("_BSF_")?"bsf.webp":c.includes("_CRPF_")?"crpf.webp":c.includes("_CISF_")?"cisf.webp":c.includes("_ITBP_")?"itbp.webp":c.includes("_SSB_")?"ssb.webp":"assam-rifles.webp";};
function logoMarkup(group,profile=false,code=""){
 if(group.multi&&(!profile||String(code||"").toUpperCase().includes("JOINT")))return '<span class="category-logo multi" aria-label="CAPF force emblems">'+group.multi.map(f=>'<img src="'+ASSET+f+'" alt="'+esc(f.replace(/\.webp$/i,"").replace(/-/g," ").toUpperCase()+" emblem")+'" loading="lazy" decoding="async">').join("")+'</span>';
 const file=group.id==="CAPF"&&profile?forceLogo(code):group.logo;
 const cls=profile?"profile-logo":"category-logo";
 return '<span class="'+cls+'"><img src="'+ASSET+file+'" alt="'+esc((group.name||group.id||'Exam')+' logo')+'" loading="lazy" decoding="async"></span>';
}
function profileCard(profile,group,base){
 const name=profile.name||profile.code;
 const langRaw=String(profile.language||"");
 const langCls=langRaw.toLowerCase().includes("hindi")?" is-hindi":langRaw.toLowerCase().includes("english")?" is-english":"";
 const tags=['<span class="profile-tag'+langCls+'">'+esc(langRaw||"General")+'</span>'];
 const durSec=Number(profile.duration_seconds??profile.durationSeconds);if(durSec>0)tags.push('<span class="profile-tag">'+Math.round(durSec/60)+' min</span>');else if(Number(profile.duration_minutes)>0)tags.push('<span class="profile-tag">'+Number(profile.duration_minutes)+' min</span>');
 const minKs=Number(profile.minimum_keystrokes??profile.minimumKeystrokes);const minKsHr=Number(profile.minimum_keystrokes_per_hour??profile.minimumKeystrokesPerHour);if(Number(profile.passing_wpm)>0)tags.push('<span class="profile-tag">'+Number(profile.passing_wpm)+' WPM</span>');else if(minKs>0)tags.push('<span class="profile-tag">'+minKs+' keystrokes</span>');else if(minKsHr>0)tags.push('<span class="profile-tag">'+minKsHr+' keystrokes/hr</span>');else if((profile.exam_code||profile.code)==='AIIMS_CRE_DEO_GRADE_A_EN')tags.push('<span class="profile-tag">2000 keystrokes</span>');
 return '<a class="profile-card" href="'+esc(base)+'/exams/'+encodeURIComponent(profile.code)+'" aria-label="View '+esc(name)+'">'+
 '<span class="profile-card-head"><span class="profile-card-kicker">'+esc(group.name)+'</span>'+logoMarkup(group,true,profile.code)+'</span>'+
 '<strong class="profile-card-title">'+esc(name)+'</strong>'+
 '<span class="profile-card-tags">'+tags.join("")+'</span>'+
 '<span class="profile-card-foot"><span class="profile-card-cta">▶ Start Test</span><span class="profile-card-meta">View rules</span></span></a>';
}
export function renderCategories(profiles,{base="",query="",language="all",family="all"}={}){
 const term=String(query||"").trim().toLocaleLowerCase();
 const lang=String(language||"all").toLowerCase();
 const approved=(Array.isArray(profiles)?profiles:[]).filter(p=>p.status==="active"&&familyForCode(p.code));
 const groups=GROUPS.map(group=>{
  const items=approved.filter(p=>familyForCode(p.code)===group.id).filter(p=>{
   const hay=[p.name,p.code,p.language,group.name,group.issuer].join(" ").toLocaleLowerCase();
   return (!term||hay.includes(term))&&(lang==="all"||String(p.language||"").toLowerCase()===lang)&&(family==="all"||family===group.id);
  }).sort((a,b)=>String(a.name||a.code).localeCompare(String(b.name||b.code)));
  return {...group,items};
 }).filter(group=>group.items.length);
 if(!groups.length)return '<div class="notice">No configured examination profiles match these filters.</div>';
 return '<div class="category-grid">'+groups.map(group=>'<details class="category" data-family="'+group.id+'"><summary class="category-summary">'+
 '<span class="category-card-top">'+logoMarkup(group)+'<span class="category-count">'+group.items.length+' '+(group.items.length===1?'test':'tests')+'</span></span>'+
 '<span class="category-copy"><strong>'+esc(group.name)+'</strong><small>'+esc(group.description)+'</small></span>'+
 '<span class="category-card-foot"><span class="category-card-cta">Open category →</span></span></summary>'+
 '<div class="profile-grid">'+group.items.map(p=>profileCard(p,group,base)).join("")+'</div></details>').join("")+'</div>';
}
export function renderFamilyFilters(profiles,active="all"){
 const list=Array.isArray(profiles)?profiles:[];
 const counts=new Map(GROUPS.map(g=>[g.id,list.filter(p=>familyForCode(p.code)===g.id).length]));
 return '<button class="filter-chip" data-family-filter="all" aria-pressed="'+(active==="all")+'">All categories</button>'+
 GROUPS.filter(g=>counts.get(g.id)>0).map(g=>'<button class="filter-chip" data-family-filter="'+g.id+'" aria-pressed="'+(active===g.id)+'">'+esc(g.name)+'</button>').join("");
}
export function getGroup(code){return GROUPS.find(g=>g.id===familyForCode(code))||null;}
export function escapeHtml(value){return esc(value);}
