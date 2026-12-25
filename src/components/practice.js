const initializePractice = () => {
'use strict';
const $=selector=>document.querySelector(selector);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profiles=[],examsById=new Map();

function renderEmptyState(grid){
 const empty=document.createElement('div');empty.className='student-empty';
 const heading=document.createElement('h3');heading.textContent='Choose an examination to begin';
 const description=document.createElement('p');
 description.textContent='Browse the examination catalogue and open an exam’s published passages. Your practice profile is prepared automatically when you enter that exam’s passage library.';
 const action=document.createElement('a');action.className='btn btn-primary btn-sm';action.href='/exams';action.textContent='Browse examinations';
 empty.append(heading,description,action);grid.append(empty);
}

function renderProfiles(){
 const grid=$('#practice-profiles');grid.replaceChildren();
 if(!profiles.length){renderEmptyState(grid);return;}
 for(const profile of profiles){
  const exam=examsById.get(Number(profile.exam_id));
  const card=document.createElement('article');card.className='student-card';
  const top=document.createElement('div');top.className='student-card-top';
  const title=document.createElement('h3');title.textContent=exam?.name||profile.exam_name||'Examination profile';
  const status=document.createElement('span');status.className='student-status';status.textContent=profile.status||'active';
  top.append(title,status);
  const summary=document.createElement('p');
  const duration=Number(profile.duration_minutes||exam?.duration_minutes||10);
  summary.textContent=[profile.language||exam?.language,profile.keyboard||exam?.keyboard,Number.isFinite(duration)&&duration>0?duration+' minute test':null].filter(Boolean).join(' · ');
  const meta=document.createElement('div');meta.className='student-card-meta';
  const facts=[
   exam?.passing_wpm!=null?exam.passing_wpm+' WPM qualifying speed':null,
   exam?.passing_accuracy!=null?exam.passing_accuracy+'% accuracy':null,
   Number(profile.progress||0)+'% stored progress'
  ].filter(Boolean);
  facts.forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions';
  const link=document.createElement('a');link.className='btn btn-primary btn-sm';
  link.href=exam?.code?'/passages?examCode='+encodeURIComponent(exam.code):'/exams';
  link.textContent='Open passage library';
  actions.append(link);card.append(top,summary,meta,actions);grid.append(card);
 }
}

async function load(){
 show('Loading your examination profiles…');
 const [profileData,examData]=await Promise.all([api('/api/student/profiles'),api('/api/exams')]);
 profiles=(profileData.profiles||[]).filter(profile=>profile.status==='active');
 const exams=examData.exams||[];
 examsById=new Map(exams.map(exam=>[Number(exam.id),exam]));
 renderProfiles();
 show('');
}
load().catch(error=>show(error.message,'error'));
};
if(window.TSZStudent?.api) initializePractice();
else window.addEventListener('tsz-student-shell-ready', initializePractice, { once: true });
