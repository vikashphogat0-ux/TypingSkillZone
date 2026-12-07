(() => {
'use strict';
const $=s=>document.querySelector(s);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profiles=[];
const formatLabels={normal:'Normal English',continuous:'Continuous',paragraph:'Para format',tabbed:'Tab & Para',linebreak:'Line breaks',custom:'Custom'};
function renderPassages(profile,payload){
 const grid=$('#student-passages');grid.replaceChildren();
 const examName=profile.exam_name||'Selected examination';
 $('#selected-profile-summary').textContent=examName+' · '+(profile.profile_language||profile.exam_language||'')+' · '+(profile.profile_keyboard||'')+' · '+profile.duration_minutes+' minutes · '+profile.passing_wpm+' WPM';
 const items=payload.passages||[];$('#passage-results-count').textContent=items.length+' published passages';
 if(!items.length){
  const empty=document.createElement('div');empty.className='student-empty';
  const h=document.createElement('h3');h.textContent='No published passages for this profile';
  const p=document.createElement('p');p.textContent='Your administrator has not published any passages for this examination yet. Draft or archived passages are not visible to students.';
  const link=document.createElement('a');link.className='btn btn-outline btn-sm';link.href='/practice';link.textContent='Choose another profile';empty.append(h,p,link);grid.append(empty);return;
 }
 items.forEach(passage=>{
  const card=document.createElement('article');card.className='student-card';
  const top=document.createElement('div');top.className='student-card-top';
  const title=document.createElement('h3');title.textContent=passage.title;
  const badge=document.createElement('span');badge.className='student-status';badge.textContent='Passage '+passage.passage_number;
  top.append(title,badge);
  const desc=document.createElement('p');desc.textContent=passage.language+' · '+(formatLabels[passage.format]||passage.format)+' · '+passage.difficulty;
  const meta=document.createElement('div');meta.className='student-card-meta';
  [passage.word_count+' words',profile.duration_minutes+' min test',profile.passing_wpm+' WPM qualifying speed'].forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions';
  const start=document.createElement('a');start.className='btn btn-primary btn-sm';start.href='/test/'+encodeURIComponent(profile.profile_id)+'/'+encodeURIComponent(passage.id);start.textContent='Start typing test';
  actions.append(start);card.append(top,desc,meta,actions);grid.append(card);
 });
}
async function loadForProfile(profileId){
 if(!profileId){show('Choose an examination profile to view its passages.');$('#student-passages').replaceChildren();return;}
 show('Loading published passages…');
 const payload=await api('/api/practice/passages?profileId='+encodeURIComponent(profileId));
 renderPassages(payload.profile,payload);show('');
}
async function init(){
 const data=await api('/api/student/profiles');profiles=(data.profiles||[]).filter(x=>x.status==='active');
 const select=$('#passage-profile-select');select.replaceChildren();
 if(!profiles.length){
  select.add(new Option('No active examination profile',''));show('Create an examination profile before selecting passages.');$('#student-passages').replaceChildren();
  const empty=document.createElement('div');empty.className='student-empty';const h=document.createElement('h3');h.textContent='No active profiles';const p=document.createElement('p');p.textContent='Add an examination profile to your account before opening the passage library.';const a=document.createElement('a');a.className='btn btn-primary';a.href='/practice';a.textContent='Go to practice centre';empty.append(h,p,a);$('#student-passages').append(empty);return;
 }
 profiles.forEach(profile=>select.add(new Option('Exam profile #'+profile.id+' · '+profile.language,profile.id)));
 const requested=new URLSearchParams(location.search).get('profileId');
 const selected=profiles.find(p=>String(p.id)===requested)||profiles[0];select.value=String(selected.id);
 await loadForProfile(selected.id);
 select.addEventListener('change',()=>{const profile=profiles.find(p=>String(p.id)===select.value);if(profile){const url=new URL(location.href);url.searchParams.set('profileId',profile.id);history.replaceState({},'',url);loadForProfile(profile.id).catch(e=>show(e.message,'error'));}});
}
init().catch(error=>show(error.message,'error'));
})();