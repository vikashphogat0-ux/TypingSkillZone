const initializePractice = () => {
'use strict';
const $=selector=>document.querySelector(selector);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;

function renderEmptyState(grid){
 const empty=document.createElement('div');empty.className='student-empty';
 const heading=document.createElement('h3');heading.textContent='Choose an examination to begin';
 const description=document.createElement('p');
 description.textContent='Browse the examination catalogue and open an exam’s published passages. Your practice profile is prepared automatically when you enter that exam’s passage library.';
 const action=document.createElement('a');action.className='btn btn-primary btn-sm';action.href='/exams';action.textContent='Browse examinations';
 empty.append(heading,description,action);grid.append(empty);
}

function renderProfiles(profiles){
 const grid=$('#practice-profiles');grid.replaceChildren();
 if(!profiles.length){renderEmptyState(grid);return;}
 profiles.forEach(profile=>{
  const card=document.createElement('article');card.className='student-card';
  const top=document.createElement('div');top.className='student-card-top';
  const title=document.createElement('h3');title.textContent=profile.exam_name||'Examination profile';
  const status=document.createElement('span');status.className='student-status';status.textContent=profile.status||'active';
  top.append(title,status);
  const duration=Number(profile.duration_minutes);
  const summary=document.createElement('p');
  summary.textContent=[profile.language,profile.keyboard,Number.isFinite(duration)&&duration>0?duration+' minute test':null].filter(Boolean).join(' · ');
  const meta=document.createElement('div');meta.className='student-card-meta';
  const facts=[
   profile.passing_wpm!=null?profile.passing_wpm+' WPM qualifying speed':null,
   profile.passing_accuracy!=null?profile.passing_accuracy+'% accuracy':null,
   (Number.isFinite(Number(profile.progress))?Number(profile.progress):0)+'% stored progress'
  ].filter(Boolean);
  facts.forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions';
  const link=document.createElement('a');link.className='btn btn-primary btn-sm';
  link.href=profile.exam_code?'/passages?examCode='+encodeURIComponent(profile.exam_code):'/exams';
  link.textContent='Open passage library';
  actions.append(link);card.append(top,summary,meta,actions);grid.append(card);
 });
}

async function load(){
 show('Loading your examination profiles…');
 const profileData=await api('/api/student/profiles');
 const profiles=(profileData.profiles||[]).filter(profile=>profile.status==='active');
 renderProfiles(profiles);
 show('');
}
load().catch(error=>show(error?.message || 'Unable to load practice profiles.','error'));
};
if(window.TSZStudent?.api) initializePractice();
else window.addEventListener('tsz-student-shell-ready', initializePractice, { once: true });
