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
  const aiims=profile.aiims_cre_config;
  const ahc=profile.ahc_typing_config;
  const facts=aiims
   ? [aiims.duration_seconds/60+' min timed session',passage.keystroke_count+' / '+aiims.minimum_keystrokes+' minimum strokes',aiims.minimum_net_wpm===null?'No WPM threshold':aiims.minimum_net_wpm+' net WPM',profile.profile_keyboard||profile.exam_keyboard||'Keyboard not specified']
   : [passage.word_count+' words',profile.duration_minutes+' min test',profile.passing_wpm+' WPM qualifying speed'];
  facts.forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions passage-card-actions';
  const route='/test/'+encodeURIComponent(profile.profile_id)+'/'+encodeURIComponent(passage.id);
  const start=document.createElement('a');start.className='btn btn-primary btn-sm';start.href=route+'?mode=exam';start.textContent='Start timed test';
  const practice=document.createElement('a');practice.className='btn btn-secondary btn-sm';practice.href=route+'?mode=practice';practice.textContent='Free practice';
  const download=document.createElement('button');download.className='btn btn-outline btn-sm';download.type='button';download.textContent='Download A4 PDF';
  download.addEventListener('click',async()=>{
   if(download.disabled)return;
   download.disabled=true;const originalLabel=download.textContent;download.textContent='Preparing PDF…';
   try{
    const detail=await api('/api/practice/passages/'+encodeURIComponent(passage.id)+'?profileId='+encodeURIComponent(profile.profile_id));
    const pdf=await import('/src/components/passage-pdf.js');
    await pdf.downloadPassageA4Pdf(detail.passage,payload.profile);
    show('');
   }catch(error){show('Could not download this passage PDF: '+(error.message||'Please try again.'),'error');}
   finally{download.disabled=false;download.textContent=originalLabel;}
  });
  if(!aiims&&!ahc)actions.append(practice);
  actions.prepend(start);actions.append(download);card.append(top,desc,meta,actions);grid.append(card);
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