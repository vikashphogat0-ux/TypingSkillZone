(() => {
'use strict';
const $=s=>document.querySelector(s);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profiles=[];
function render(profile,payload){
 const grid=$('#mock-grid');grid.replaceChildren();
 const items=payload.passages||[];$('#mock-count').textContent=items.length+' available passage(s)';
 $('#mock-profile-summary').textContent=[
  profile.exam_name,
  profile.profile_language,
  profile.profile_keyboard,
  Number(profile.duration_minutes)>0?profile.duration_minutes+' minutes':null,
  Number(profile.passing_wpm)>0?profile.passing_wpm+' WPM qualifying speed':null
 ].filter(Boolean).join(' · ');
 if(!items.length){const empty=document.createElement('div');empty.className='student-empty';const h=document.createElement('h3');h.textContent='No published passages yet';const p=document.createElement('p');p.textContent='Your administrator has not published any passages for this examination profile.';const a=document.createElement('a');a.className='btn btn-outline btn-sm';a.href='/exams';a.textContent='Choose another examination';empty.append(h,p,a);grid.append(empty);return;}
 items.forEach(p=>{
  const card=document.createElement('article');card.className='student-card';
  const top=document.createElement('div');top.className='student-card-top';
  const h=document.createElement('h3');h.textContent=p.title;
  const badge=document.createElement('span');badge.className='student-status';badge.textContent='Mock passage '+p.passage_number;top.append(h,badge);
  const desc=document.createElement('p');desc.textContent=p.language+' · '+p.format+' · '+p.difficulty;
  const meta=document.createElement('div');meta.className='student-card-meta';
  [Number(p.word_count)>0?p.word_count+' words':null,Number(profile.duration_minutes)>0?profile.duration_minutes+' min':null,Number(profile.passing_wpm)>0?profile.passing_wpm+' WPM qualifying speed':null].filter(Boolean).forEach(text=>{const span=document.createElement('span');span.textContent=text;meta.append(span);});
  const action=document.createElement('div');action.className='student-card-actions';
  const link=document.createElement('a');link.className='btn btn-primary btn-sm';link.href='/test/'+encodeURIComponent(profile.profile_id)+'/'+encodeURIComponent(p.id)+'?mode=mock';link.textContent='Start mock test';
  action.append(link);card.append(top,desc,meta,action);grid.append(card);
 });
}
async function load(profileId){
 if(!profileId){show('Select an active examination profile to view mock passages.');return;}
 show('Loading published mock passages…');
 const data=await api('/api/practice/passages?profileId='+encodeURIComponent(profileId));render(data.profile,data);show('');
}
async function init(){
 const data=await api('/api/student/profiles');profiles=(data.profiles||[]).filter(x=>x.status==='active');
 const select=$('#mock-profile-select');select.replaceChildren();
 if(!profiles.length){select.add(new Option('No active profile',''));show('No examination profile is linked to this account yet. Choose an examination from the catalogue to open its passage library; the profile is prepared automatically.');$('#mock-grid').replaceChildren();return;}
 profiles.forEach(p=>select.add(new Option(p.exam_name+' · '+p.language,p.id)));
 const requested=new URLSearchParams(location.search).get('profileId');
 const selected=profiles.find(p=>String(p.id)===requested)||profiles[0];select.value=String(selected.id);await load(selected.id);
 select.addEventListener('change',()=>load(Number(select.value)).catch(e=>show(e.message,'error')));
}
init().catch(error=>show(error.message,'error'));
})();