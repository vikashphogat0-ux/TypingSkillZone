const DB_NAME='tsz-passage-import-drafts';
const DB_VERSION=1;
const STORE='drafts';
const DRAFT_KEY='active';
const DRAFT_TTL_MS=7*24*60*60*1000;
function openDraftDb(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(new Error('This browser does not support local import recovery storage.'));return;}
  const request=indexedDB.open(DB_NAME,DB_VERSION);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'key'});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error('Unable to open local import recovery storage.'));
 });
}
async function withDraftStore(mode,action){
 const db=await openDraftDb();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);
  let result;
  try{result=action(store);}catch(error){reject(error);return;}
  tx.oncomplete=()=>resolve(result?.result??result);
  tx.onerror=()=>reject(tx.error||new Error('Local import recovery storage failed.'));
  tx.onabort=()=>reject(tx.error||new Error('Local import recovery storage was interrupted.'));
 });}finally{db.close();}
}
export async function savePassageImportDraft(batchId,queue){
 return withDraftStore('readwrite',store=>store.put({key:DRAFT_KEY,batchId,queue,updatedAt:Date.now()}));
}
export async function loadPassageImportDraft(){
 const draft=await withDraftStore('readonly',store=>store.get(DRAFT_KEY));
 if(!draft)return null;
 if(!Number.isFinite(Number(draft.updatedAt))||Date.now()-Number(draft.updatedAt)>DRAFT_TTL_MS){
  await clearPassageImportDraft();
  return null;
 }
 return draft;
}
export async function clearPassageImportDraft(){
 return withDraftStore('readwrite',store=>store.delete(DRAFT_KEY));
}
