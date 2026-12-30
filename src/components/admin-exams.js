(() => {
'use strict';
const $=selector=>document.querySelector(selector);
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
let records=[];
const message=$('#exam-message');
const setMessage=(text,success=false)=>{if(!message)return;message.textContent=text;message.classList.toggle('success',success);};
const clearAdminSession=()=>{['tsz_admin_authenticated','tsz_admin_auth_token','tsz_admin_user_name','tsz_admin_user_email'].forEach(key=>{try{localStorage.removeItem(key);}catch{}});};
const redirectToLogin=()=>{clearAdminSession();location.replace('/admin/login?redirect='+encodeURIComponent(location.pathname+location.search));};
const api=async(url,options={})=>{
 const response=await fetch(url,{...options,cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const body=await response.json().catch(()=>({}));
 if(response.status===401||response.status===403){redirectToLogin();throw new Error('Administrator session is no longer valid.');}
 if(!response.ok)throw new Error(body.error||'The request could not be completed.');
 return body;
};
function render(){
 const query=($('#exam-search').value||'').trim().toLowerCase();
 const list=records.filter(item=>!query||(String(item.name)+' '+String(item.code)+' '+String(item.language)).toLowerCase().includes(query));
 $('#exams-count').textContent=list.length+' of '+records.length+' configurations';
 $('#exams-total').textContent=String(records.length);
 $('#exams-active').textContent=String(records.filter(item=>item.status==='active').length);
 $('#exams-inactive').textContent=String(records.filter(item=>item.status!=='active').length);
 $('#exams-languages').textContent=String(new Set(records.map(item=>item.language)).size);
 const body=$('#exams-table-body');body.replaceChildren();
 if(!list.length){
  const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=8;cell.className='empty-row';
  cell.textContent=query?'No examinations match this search.':'No examination configurations are stored.';
  row.append(cell);body.append(row);return;
 }
 for(const exam of list){
  const row=document.createElement('tr');
  const name=document.createElement('td'),title=document.createElement('strong'),code=document.createElement('div');
  title.textContent=exam.name;code.className='muted-text';code.textContent=exam.code;name.append(title,code);
  const values=[exam.language,exam.keyboard,String(exam.duration_minutes)+' min',String(exam.passing_wpm)+' WPM',String(exam.passing_accuracy)+'%',exam.status];
  row.append(name,...values.map(value=>{const cell=document.createElement('td');cell.textContent=String(value??'—');return cell;}));
  const action=document.createElement('td'),actions=document.createElement('div');actions.className='action-row';
  const view=document.createElement('details');view.className='admin-profile-rules';
  const summary=document.createElement('summary');summary.textContent='View rules';
  let storedConfiguration=exam.profile_configuration||{};
  if(typeof storedConfiguration==='string'){try{storedConfiguration=JSON.parse(storedConfiguration);}catch{storedConfiguration={};}}
  const stored=document.createElement('pre');stored.textContent='Stored configuration\n'+JSON.stringify(storedConfiguration,null,2)+'\n\nResolved runtime configuration\n'+JSON.stringify(exam.resolved_configuration||{},null,2);
  view.append(summary,stored);
  const edit=document.createElement('button');edit.type='button';edit.className='btn btn-outline btn-sm';edit.textContent='Edit';edit.addEventListener('click',()=>editExam(exam));
  const toggle=document.createElement('button');toggle.type='button';toggle.className='btn btn-secondary btn-sm';toggle.textContent=exam.status==='active'?'Deactivate':'Activate';
  toggle.addEventListener('click',async()=>{
   toggle.disabled=true;
   try{await api('/api/admin/exams/'+encodeURIComponent(exam.id),{method:'PATCH',body:JSON.stringify({status:exam.status==='active'?'inactive':'active'})});setMessage('Examination status updated.',true);await load();}
   catch(error){setMessage(error?.message);toggle.disabled=false;}
  });
  actions.append(edit,toggle);action.append(view,actions);row.append(action);body.append(row);
 }
}
function editExam(exam){
 $('#exam-id').value=String(exam.id);
 $('#exam-code').value=exam.code||'';
 $('#exam-name').value=exam.name||'';
 $('#exam-description').value=exam.description||'';
 $('#exam-language').value=exam.language||'';
 $('#exam-keyboard').value=exam.keyboard||'';
 $('#exam-duration').value=String(exam.duration_minutes??10);
 $('#exam-speed').value=String(exam.passing_wpm??30);
 $('#exam-accuracy').value=String(exam.passing_accuracy??90);
 $('#exam-evaluation-mode').value=exam.evaluation_mode||'character';
 $('#exam-error-penalty').value=String(exam.error_penalty??1);
 $('#exam-max-errors').value=exam.max_errors==null?'':String(exam.max_errors);
 $('#exam-passage-format').value=exam.passage_format||'continuous';
 $('#exam-input-mode').value=exam.input_mode||'paper-to-screen';
 $('#exam-order').value=String(exam.display_order??0);
 $('#exam-status').value=exam.status||'active';
 $('#exam-backspace').checked=Number(exam.backspace_allowed)!==0;
 $('#exam-delete').checked=Number(exam.delete_allowed)===1;
 $('#exam-arrows').checked=Number(exam.arrow_keys_allowed)===1;
 $('#exam-paste').checked=Number(exam.paste_disabled)!==0;
 $('#exam-live-errors').checked=Number(exam.show_errors_live)!==0;
 let profileConfiguration = exam.profile_configuration || {};
 if (typeof profileConfiguration === 'string') { try { profileConfiguration = JSON.parse(profileConfiguration); } catch { profileConfiguration = {}; } }
 $('#exam-profile-configuration').value=JSON.stringify(profileConfiguration, null, 2);
 $('#exam-resolved-configuration').textContent=JSON.stringify(exam.resolved_configuration || {}, null, 2);
 $('#exam-form-title').textContent='Edit approved examination';
 $('#exam-save').textContent='Save changes';
 $('#exam-cancel').hidden=false;
 $('.admin-create-panel').open=true;
 $('#exam-code').focus();
}
function resetForm(){
 $('#exam-form').reset();
 $('#exam-id').value='';
 $('#exam-form-title').textContent='Edit approved examination';
 $('#exam-save').textContent='Save changes';
 $('#exam-cancel').hidden=true;
 $('#exam-backspace').checked=true;
 $('#exam-delete').checked=false;
 $('#exam-arrows').checked=false;
 $('#exam-paste').checked=true;
 $('#exam-live-errors').checked=true;
 $('#exam-profile-configuration').value='{}';
 $('#exam-resolved-configuration').textContent='Select an existing exam to inspect its resolved configuration.';
 $('#exam-error-penalty').value='1';
 $('#exam-duration').value='10';
 $('#exam-speed').value='30';
 $('#exam-accuracy').value='90';
 $('#exam-status').value='active';
 $('#exam-passage-format').value='continuous';
 $('#exam-input-mode').value='paper-to-screen';
 $('.admin-create-panel').open=false;
}
async function load(){
 $('#exams-refresh').disabled=true;
 try{const data=await api('/api/admin/exams');records=data.exams||[];render();}
 catch(error){setMessage(error?.message);const body=$('#exams-table-body');body.replaceChildren();const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=8;cell.className='empty-row';cell.textContent='Unable to load examination configurations.';row.append(cell);body.append(row);}
 finally{$('#exams-refresh').disabled=false;}
}
$('#exam-search').addEventListener('input',render);
$('#exams-refresh').addEventListener('click',load);
$('#exam-cancel').addEventListener('click',resetForm);
$('#exam-form').addEventListener('submit',async event=>{
 event.preventDefault();
 let profileConfiguration;
 try {
  profileConfiguration=JSON.parse($('#exam-profile-configuration').value||'{}');
  if(!profileConfiguration||typeof profileConfiguration!=='object'||Array.isArray(profileConfiguration))throw new Error('Profile configuration must be a JSON object.');
 } catch(error) { setMessage('Invalid profile configuration JSON: '+error?.message); return; }
 const button=$('#exam-save'),id=$('#exam-id').value;
 if(!id){setMessage('Select an existing approved examination from the list before saving.');return;}
 button.disabled=true;setMessage('');
 const maxErrorsValue=$('#exam-max-errors').value.trim();
 const payload={
  code:$('#exam-code').value.trim(),name:$('#exam-name').value.trim(),description:$('#exam-description').value.trim(),
  language:$('#exam-language').value.trim(),keyboard:$('#exam-keyboard').value.trim(),
  durationMinutes:Number($('#exam-duration').value),passingWpm:Number($('#exam-speed').value),
  passingAccuracy:Number($('#exam-accuracy').value),evaluationMode:$('#exam-evaluation-mode').value,
  errorPenalty:Number($('#exam-error-penalty').value),maxErrors:maxErrorsValue===''?null:Number(maxErrorsValue),
  passageFormat:$('#exam-passage-format').value,inputMode:$('#exam-input-mode').value,
  displayOrder:Number($('#exam-order').value||0),status:$('#exam-status').value,
  backspaceAllowed:$('#exam-backspace').checked,deleteAllowed:$('#exam-delete').checked,
  arrowKeysAllowed:$('#exam-arrows').checked,pasteDisabled:$('#exam-paste').checked,
  showErrorsLive:$('#exam-live-errors').checked,
  profileConfiguration
 };
 try{
  await api('/api/admin/exams/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(payload)});
  setMessage('Examination and typing rules saved.',true);
  resetForm();await load();
 }catch(error){setMessage(error?.message);}
 finally{button.disabled=false;}
});
if(!token){redirectToLogin();return;}
load();
})();
