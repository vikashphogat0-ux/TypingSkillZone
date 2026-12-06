(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
let exams=[],passages=[];
const message=$('#passage-message');
const notify=(text,ok=false)=>{message.textContent=text;message.classList.toggle('success',Boolean(ok));};
const api=async(url,options={})=>{
 const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Request failed');
 return data;
};
const wordCount=text=>String(text||'').trim().split(/\s+/u).filter(Boolean).length;
function resetForm(){
 $('#passage-form').reset();$('#passage-id').value='';$('#passage-status').value='draft';
 $('#passage-form-title').textContent='Create passage';$('#passage-save').textContent='Save passage';$('#passage-cancel').hidden=true;
 $('#passage-content').value='';updateCount();
}
function updateCount(){const text=$('#passage-content').value;$('#passage-word-count').textContent=wordCount(text)+' words';$('#passage-char-count').textContent=text.length+' characters';}
function render(){
 const query=($('#passage-search').value||'').trim().toLowerCase(),status=$('#passage-status-filter').value;
 const list=passages.filter(p=>(status==='all'||p.status===status)&&(!query||[p.title,p.exam_name,p.exam_code,p.passage_number,p.language].some(v=>String(v||'').toLowerCase().includes(query))));
 $('#passage-count').textContent=list.length+' of '+passages.length+' passages';
 $('#passage-total').textContent=passages.length;$('#passage-published').textContent=passages.filter(p=>p.status==='published').length;
 $('#passage-draft').textContent=passages.filter(p=>p.status==='draft').length;$('#passage-archived').textContent=passages.filter(p=>p.status==='archived').length;
 const body=$('#passage-table');body.replaceChildren();
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=8;td.className='empty-row';td.textContent=query?'No passages match the selected filters.':'No passage records have been created yet. Use the editor above to add the first passage.';tr.append(td);body.append(tr);return;}
 for(const passage of list){
  const tr=document.createElement('tr');
  const title=document.createElement('td'),strong=document.createElement('strong'),sub=document.createElement('div');strong.textContent='#'+passage.passage_number+' · '+passage.title;sub.className='muted-text';sub.textContent='ID '+passage.id;title.append(strong,sub);
  const exam=document.createElement('td');exam.textContent=passage.exam_name+' ('+passage.exam_code+')';
  const language=document.createElement('td');language.textContent=passage.language;
  const words=document.createElement('td');words.textContent=String(passage.word_count);
  const format=document.createElement('td');format.textContent=passage.format;
  const difficulty=document.createElement('td');difficulty.textContent=passage.difficulty;
  const status=document.createElement('td'),pill=document.createElement('span');pill.className='status-pill status-pill--'+(passage.status==='published'?'active':passage.status==='archived'?'inactive':'pending');pill.textContent=passage.status;status.append(pill);
  const actions=document.createElement('td'),wrap=document.createElement('div');wrap.className='action-row';
  const edit=document.createElement('button');edit.type='button';edit.className='btn btn-outline btn-sm';edit.textContent='Edit';edit.addEventListener('click',()=>editPassage(passage));
  const state=document.createElement('button');state.type='button';state.className='btn btn-secondary btn-sm';state.textContent=passage.status==='published'?'Archive':passage.status==='archived'?'Restore':'Publish';
  state.addEventListener('click',async()=>{state.disabled=true;const next=passage.status==='published'?'archived':passage.status==='archived'?'draft':'published';try{await api('/api/admin/passages/'+passage.id,{method:'PATCH',body:JSON.stringify({status:next})});notify('Passage status changed to '+next+'.',true);await loadPassages();}catch(e){notify(e.message);state.disabled=false;}});
  wrap.append(edit,state);actions.append(wrap);tr.append(title,exam,language,words,format,difficulty,status,actions);body.append(tr);
 }
}
function editPassage(p){
 $('#passage-id').value=p.id;$('#passage-exam').value=String(p.exam_id);$('#passage-number').value=p.passage_number;
 $('#passage-title').value=p.title;$('#passage-language').value=p.language;$('#passage-format').value=p.format;
 $('#passage-difficulty').value=p.difficulty;$('#passage-status').value=p.status;$('#passage-order').value=p.display_order||0;
 $('#passage-content').value=p.content||'';$('#passage-form-title').textContent='Edit passage';$('#passage-save').textContent='Save changes';$('#passage-cancel').hidden=false;
 $('#passage-exam').disabled=true;$('#passage-editor').open=true;updateCount();$('#passage-title').focus();
}
async function loadExams(){
 const data=await api('/api/admin/exams');exams=data.exams||[];
 const select=$('#passage-exam');select.replaceChildren(new Option('Select examination',''));
 exams.forEach(exam=>select.add(new Option(exam.name+' · '+exam.code,exam.id)));
 if(exams.length)select.value=String(exams[0].id);
 updateLanguage();
}
function updateLanguage(){const exam=exams.find(item=>String(item.id)===$('#passage-exam').value);$('#passage-language').value=exam?exam.language:'';}
async function loadPassages(){
 $('#passage-refresh').disabled=true;
 try{const data=await api('/api/admin/passages?limit=500');passages=data.passages||[];render();}
 catch(e){notify(e.message);$('#passage-table').innerHTML='<tr><td class="empty-row" colspan="8">Unable to load stored passages.</td></tr>';}
 finally{$('#passage-refresh').disabled=false;}
}
$('#passage-content').addEventListener('input',updateCount);
$('#passage-exam').addEventListener('change',updateLanguage);
$('#passage-search').addEventListener('input',render);$('#passage-status-filter').addEventListener('change',render);
$('#passage-refresh').addEventListener('click',loadPassages);$('#passage-cancel').addEventListener('click',()=>{$('#passage-exam').disabled=false;resetForm();});
$('#passage-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=$('#passage-save');button.disabled=true;notify('');
 const id=$('#passage-id').value;
 const payload={passageNumber:Number($('#passage-number').value),title:$('#passage-title').value.trim(),content:$('#passage-content').value.trim(),language:$('#passage-language').value,format:$('#passage-format').value,difficulty:$('#passage-difficulty').value,status:$('#passage-status').value,displayOrder:Number($('#passage-order').value||0)};
 if(!id)payload.examId=Number($('#passage-exam').value);
 try{
  await api(id?'/api/admin/passages/'+id:'/api/admin/passages',{method:id?'PATCH':'POST',body:JSON.stringify(payload)});
  notify(id?'Passage updated successfully.':'Passage saved successfully.',true);
  $('#passage-exam').disabled=false;resetForm();await loadPassages();
 }catch(error){notify(error.message);}
 finally{button.disabled=false;}
});
if(!token){location.replace('/login?redirect='+encodeURIComponent('/admin/passages'));return;}
(async()=>{try{await loadExams();await loadPassages();}catch(error){notify(error.message);}})();
})();