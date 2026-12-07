import { evaluateTyping, analyzeTyping, countCharacterErrors, createLiveWordAligner } from '../typing-evaluator.js?v=tsz-simulator-20261207-r3';
import { renderTypingAnalysis } from './typing-analysis-view.js?v=tsz-simulator-20261207-r3';
import { downloadPassageA4Pdf } from './passage-pdf.js?v=tsz-simulator-20261207-r3';
(() => {
'use strict';
const $=id=>document.getElementById(id);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const params=new URLSearchParams(location.search);
const profileId=Number(params.get('profileId'));
const passageId=Number(params.get('passageId'));
const requestedMock=params.get('mode')==='mock';
let mode=requestedMock?'mock':(params.get('mode')==='practice'?'practice':'exam');
let displayMode=['screen-to-screen','highlighted','paper-to-screen'].includes(params.get('displayMode'))?params.get('displayMode'):'screen-to-screen';
const layout=$('test-layout');
const state={status:'loading',startTime:null,endTime:null,elapsedTime:0,timerInterval:null,typedText:'',keystrokes:[],isComposing:false,sessionId:null,sessionSaved:false,resultSaved:false,finishedResults:null,finishedAnalysis:null,inputMetrics:{textInputEvents:0,backspacePresses:0,deletePresses:0,enterPresses:0,tabPresses:0}};
let passageContent='';
let testConfig=null;
let passage=null;
let passageFormatter={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,fontFamily:'auto',containerWidth:1180};
let passageWordRanges=[];
let liveWordAligner=null;
let liveCompletedWords=[];
let lastMappedExpectedIndex=-1;
let liveAlignmentDirty=true;
const elements={
 layout,header:$('test-header'),examName:$('test-exam-name'),passageTitle:$('test-passage-title'),
 passageArea:$('passage-area'),paperNotice:$('paper-to-screen-notice'),
 timerValue:$('timer-value'),timerLabel:$('timer-label'),grossWpm:$('gross-wpm'),netWpm:$('net-wpm'),accuracy:$('accuracy'),errors:$('errors'),
 finishPractice:$('finish-practice-btn'),downloadPaper:$('download-paper-reference'),downloadPaperActive:$('download-paper-reference-active'),
 displayModeBadge:$('passage-display-mode-badge'),wordProgress:$('word-progress'),
 passageContainer:$('passage-container'),passageSheetExam:$('passage-sheet-exam'),passageSheetTitle:$('passage-sheet-title'),
 passageSheetNumber:$('passage-sheet-number'),passageSheetRecordId:$('passage-sheet-record-id'),passageSheetWordCount:$('passage-sheet-word-count'),passageSheetCharacterCount:$('passage-sheet-character-count'),
 typingInput:$('typing-input'),typedDisplay:$('typed-display'),inputWrapper:$('input-wrapper'),
 progressFill:$('progress-fill'),progressText:$('progress-text'),startModalOverlay:$('start-modal-overlay'),
 endModalOverlay:$('end-modal-overlay'),pauseOverlay:$('pause-overlay'),confirmStart:$('confirm-start'),
 cancelStart:$('cancel-start'),resumeBtn:$('resume-btn'),endTestBtn:$('end-test-btn'),retakeTest:$('retake-test'),
 exitToDashboard:$('exit-to-dashboard'),exitBtn:$('exit-btn'),fullscreenBtn:$('fullscreen-btn'),
 inputHints:$('input-hints'),backspaceHint:$('backspace-hint'),pasteHint:$('paste-hint'),
 passageSheetExam:$('passage-sheet-exam'),passageSheetTitle:$('passage-sheet-title'),
 passageSheetNumber:$('passage-sheet-number'),passageSheetRecordId:$('passage-sheet-record-id'),
 passageSheetWordCount:$('passage-sheet-word-count'),passageSheetCharacterCount:$('passage-sheet-character-count')
};
let splash=null;
function showSplash(title,description,actionUrl='/passages'){
 if(!splash){splash=document.createElement('div');splash.className='test-boot-screen';document.body.appendChild(splash);}
 splash.replaceChildren();
 const panel=document.createElement('section');panel.className='test-boot-card';
 const eyebrow=document.createElement('p');eyebrow.className='test-boot-eyebrow';eyebrow.textContent='TYPINGSKILLZONE';
 const heading=document.createElement('h1');heading.textContent=title;
 const message=document.createElement('p');message.textContent=description;
 const link=document.createElement('a');link.className='btn btn-primary';link.href=actionUrl;link.textContent='Back to passage library';
 panel.append(eyebrow,heading,message,link);splash.append(panel);layout.hidden=true;
}
function hideSplash(){if(splash){splash.remove();splash=null;}layout.hidden=false;}
async function api(url,options={}){
 const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Request failed with status '+response.status);
 return data;
}
const segmenter=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const units=text=>segmenter?Array.from(segmenter.segment(text),item=>item.segment):Array.from(text);
function formatTime(seconds){const s=Math.max(0,Math.floor(seconds));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function setModalConfig(){
 elements.examName.textContent=testConfig.examName;
 elements.passageTitle.textContent='Passage '+testConfig.passageNumber+' · '+testConfig.passageTitle;
 renderPassageSheetInfo();
 $('modal-exam-name').textContent=testConfig.examName;
 $('modal-passage-title').textContent='Passage '+testConfig.passageNumber+' · '+testConfig.passageTitle;
 $('timer-value').textContent=formatTime(testConfig.duration);
 const values=[
  formatTime(testConfig.duration),testConfig.language,
  testConfig.backspaceAllowed?'Allowed':'Not allowed',
  testConfig.evaluationMode==='word'?'Whole-word':'Character-level',
  testConfig.requiredNetWPM+' WPM',testConfig.minAccuracy+'%'
 ];
 document.querySelectorAll('.config-list dd').forEach((node,index)=>{if(values[index]!==undefined)node.textContent=values[index];});
 elements.backspaceHint.hidden=false;
 elements.backspaceHint.lastChild.textContent=testConfig.backspaceAllowed?' allowed':' disabled';
 elements.pasteHint.hidden=false;
 elements.pasteHint.lastChild.textContent=testConfig.pasteDisabled?' disabled':' allowed';
 if(!testConfig.showErrorsLive){
  const item=elements.errors.closest('.stat-item');if(item)item.hidden=true;
  const divider=elements.errors.closest('.stat-item')?.previousElementSibling;if(divider?.classList.contains('stat-divider'))divider.hidden=true;
 }
}

function applyTypingMode(value){
 const selected=value==='practice'?'practice':'exam';
 mode=selected==='practice'?'practice':(requestedMock?'mock':'exam');
 const practice=selected==='practice';
 const radio=document.querySelector('input[name="typing-mode"][value="'+selected+'"]');
 if(radio)radio.checked=true;
 if(elements.timerLabel)elements.timerLabel.textContent=practice?'Elapsed time':'Time remaining';
 elements.timerValue.textContent=formatTime(practice?0:testConfig.duration);
 const values=document.querySelectorAll('.config-list dd');
 if(values[0])values[0].textContent=practice?'No time limit':formatTime(testConfig.duration);
 if(values[4])values[4].textContent=practice?'Practice target · '+testConfig.requiredNetWPM+' WPM':testConfig.requiredNetWPM+' WPM';
 elements.confirmStart.textContent=practice?'Start free practice':'Start selected interface';
 $('start-modal-title').textContent='Choose Your Typing Interface';
 $('typing-mode-description').textContent=practice
  ? 'Free practice has no countdown. Your elapsed time is recorded, and you finish when you are ready.'
  : 'Timed exam uses the examination duration and qualification rules. The countdown begins with your first keystroke.';
 if(elements.finishPractice)elements.finishPractice.hidden=!practice;
}
function applyDisplayMode(value){
 displayMode=['screen-to-screen','highlighted','paper-to-screen'].includes(value)?value:'screen-to-screen';
 const radio=document.querySelector('input[name="display-mode"][value="'+displayMode+'"]');
 if(radio)radio.checked=true;
 elements.layout.dataset.displayMode=displayMode;
 const paperMode=displayMode==='paper-to-screen';
 if(elements.passageArea){elements.passageArea.hidden=paperMode;elements.passageArea.setAttribute('aria-hidden',String(paperMode));}
 if(elements.paperNotice){elements.paperNotice.hidden=!paperMode;elements.paperNotice.setAttribute('aria-hidden',String(!paperMode));}
 const row=$('paper-reference-download-row');
 if(row){row.hidden=!paperMode;row.setAttribute('aria-hidden',String(!paperMode));}
 const labels={
  'screen-to-screen':'SCREEN TO SCREEN',
  highlighted:'HIGHLIGHTED MODE',
  'paper-to-screen':'PAPER TO SCREEN'
 };
 if(elements.displayModeBadge){
  elements.displayModeBadge.textContent=labels[displayMode];
  elements.displayModeBadge.dataset.mode=displayMode;
 }
 const descriptions={
  'screen-to-screen':'Reference passage above; typing area below. Word position follows your typed sequence.',
  highlighted:'The active reference word follows the aligned word sequence. Detailed errors appear after submission.',
  'paper-to-screen':'The reference passage is hidden while typing. Download or print the A4 sheet; the same full error map appears after submission.'
 };
 const description=$('display-mode-description');
 if(description)description.textContent=descriptions[displayMode];
 const confirm=$('confirm-start');
 if(confirm&&mode!=='practice')confirm.textContent='Start '+({ 'screen-to-screen':'Screen-to-Screen','highlighted':'Highlighted','paper-to-screen':'Paper-to-Screen' }[displayMode]||'selected interface');
 renderPassage();
}
function renderPassageSheetInfo(){
 if(!testConfig||!passage)return;
 const words=(passageContent.match(/\S+/gu)||[]).length;
 elements.passageSheetExam.textContent=(testConfig.examName||'Examination')+' · '+String(testConfig.language||'English').toUpperCase();
 elements.passageSheetTitle.textContent=testConfig.passageTitle||('Passage '+testConfig.passageNumber);
 elements.passageSheetNumber.textContent='PASSAGE '+String(testConfig.passageNumber).padStart(2,'0');
 elements.passageSheetRecordId.textContent='PASSAGE ID · '+testConfig.passageId;
 elements.passageSheetWordCount.textContent=String(words);
 elements.passageSheetCharacterCount.textContent=String(units(passageContent).length);
}

function showStartModal(){elements.startModalOverlay.hidden=false;elements.startModalOverlay.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';}
function hideStartModal(){elements.startModalOverlay.hidden=true;elements.startModalOverlay.setAttribute('aria-hidden','true');document.body.style.overflow='';}
function toast(text){
 const node=document.createElement('div');node.className='toast';node.textContent=text;
 node.style.cssText='position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#172033;color:#fff;padding:12px 20px;border-radius:9px;z-index:1500;max-width:min(90vw,520px);font-size:13px;text-align:center';
 document.body.append(node);setTimeout(()=>node.remove(),3200);
}
function applyPassageFormatter(){
 const config=passageFormatter||{};
 const container=elements.passageContainer;
 if(!container)return;
 container.style.maxWidth=Math.min(1200,Math.max(480,Number(config.containerWidth)||1180))+'px';
 container.style.fontSize=Math.min(24,Math.max(10,Number(config.fontSize)||16))+'px';
 container.style.lineHeight=String(Math.min(3,Math.max(1,Number(config.lineSpacing)||1.9)));
 container.style.textAlign=['left','right','center','justify'].includes(config.textAlign)?config.textAlign:'left';
 container.style.tabSize=String(Math.min(16,Math.max(2,Number(config.tabWidth)||8)));
 container.style.whiteSpace='pre-wrap';
 container.style.textIndent='0';
 const fontStacks={
  auto:/hindi|devanagari/i.test(passage?.language||'')?'"Noto Sans Devanagari",Mangal,sans-serif':'"IBM Plex Mono",monospace',
  'ibm-plex-mono':'"IBM Plex Mono",monospace',
  arial:'Arial,sans-serif',
  'courier-new':'"Courier New",monospace',
  'noto-sans-devanagari':'"Noto Sans Devanagari",Mangal,sans-serif',
  mangal:'Mangal,"Noto Sans Devanagari",sans-serif'
 };
 container.style.fontFamily=fontStacks[config.fontFamily]||fontStacks.auto;
 container.style.setProperty('--passage-paragraph-spacing',Math.min(48,Math.max(0,Number(config.paragraphSpacing)||0))+'px');
}

function buildPassageWordRanges(source){
 const words=[];
 const matcher=/\S+/gu;
 let match,sourceCursor=0,graphemeCursor=0;
 while((match=matcher.exec(source))){
  graphemeCursor+=units(source.slice(sourceCursor,match.index)).length;
  const start=graphemeCursor;
  graphemeCursor+=units(match[0]).length;
  words.push({index:words.length,start,end:graphemeCursor,text:match[0]});
  sourceCursor=matcher.lastIndex;
 }
 return words;
}
function resetLiveWordAligner(){
 liveWordAligner=createLiveWordAligner(passageContent);
 liveCompletedWords=[];
 lastMappedExpectedIndex=-1;
 passageWordRanges=buildPassageWordRanges(passageContent);
}
function syncLiveWordAligner(){
 const currentText=String(state.typedText||'');
 if(!liveAlignmentDirty&&!/\s$/u.test(currentText))return;
 const completed=currentText.match(/\S+(?=\s)/gu)||[];
 let samePrefix=completed.length>=liveCompletedWords.length;
 if(samePrefix){
  for(let index=0;index<liveCompletedWords.length;index++){
   if(completed[index]!==liveCompletedWords[index]){samePrefix=false;break;}
  }
 }
 if(!samePrefix){
  liveWordAligner=createLiveWordAligner(passageContent);
  liveCompletedWords=[];
 }
 for(let index=liveCompletedWords.length;index<completed.length;index++){
  liveWordAligner.append(completed[index]);
 }
 liveCompletedWords=completed;
 lastMappedExpectedIndex=liveWordAligner.getLastMatchedExpectedIndex();
}
function activeReferenceWordRange(){
 if(!passageWordRanges.length)return null;
 syncLiveWordAligner();
 const typedTail=String(state.typedText||'').match(/\S+$/u)?.[0]||'';
 const nextIndex=Math.max(0,Math.min(passageWordRanges.length-1,lastMappedExpectedIndex+1));
 if(!typedTail)return passageWordRanges[nextIndex]||passageWordRanges[passageWordRanges.length-1];
 if(typedTail.length<=2)return passageWordRanges[nextIndex];

 // Search a short window after the last aligned reference word, but penalise
 // forward jumps. An inserted word remains unaligned instead of shifting the
 // reference pointer for every subsequent word.
 const normalized=typedTail.toLocaleLowerCase();
 let best=passageWordRanges[nextIndex],bestScore=Number.POSITIVE_INFINITY;
 const end=Math.min(passageWordRanges.length,nextIndex+9);
 for(let index=nextIndex;index<end;index++){
  const candidate=passageWordRanges[index];
  const distance=countCharacterErrors(normalized,candidate.text.toLocaleLowerCase());
  const score=distance+(index-nextIndex)*1.5;
  if(score<bestScore){bestScore=score;best=candidate;}
 }
 return best;
}
function renderPassage(){
 const expected=units(passageContent);
 syncLiveWordAligner();
 const activeRange=displayMode==='paper-to-screen'?null:activeReferenceWordRange();
 const fragment=document.createDocumentFragment();
 const paragraphFormat=['paragraph','tabbed','custom'].includes(passage?.format);
 const singleEnter=passageFormatter.paragraphSeparator==='single';
 expected.forEach((char,index)=>{
  const span=document.createElement('span');span.className='passage-char';
  if(activeRange&&index>=activeRange.start&&index<activeRange.end)span.classList.add('current-word');
  if(activeRange&&index===activeRange.start)span.classList.add('current');
  if(paragraphFormat&&char==='\n'&&(singleEnter||expected[index-1]==='\n')){
   span.classList.add('paragraph-break');
   span.style.display='block';
   span.style.height=(Number(passageFormatter.paragraphSpacing)||0)+'px';
   span.style.lineHeight='0';
   span.style.whiteSpace='normal';
  }
  if(['paragraph','custom'].includes(passage?.format)&&Number(passageFormatter.indentation)>0&&(index===0||(expected[index-1]==='\n'&&expected[index-2]==='\n'))){
   span.style.display='inline-block';
   span.style.marginInlineStart=Number(passageFormatter.indentation)+'px';
  }
  span.textContent=char;fragment.append(span);
 });
 elements.passageContainer.replaceChildren(fragment);
 applyPassageFormatter();
 if(activeRange&&(displayMode==='highlighted'||displayMode==='screen-to-screen')){
  const active=elements.passageContainer.querySelector('.passage-char.current');
  if(active)active.scrollIntoView({block:'nearest',behavior:'auto'});
 }
}

function renderTyped(){
 const input=elements.typingInput;
 const hadFocus=document.activeElement===input;
 const selectionStart=input.selectionStart??state.typedText.length;
 const selectionEnd=input.selectionEnd??selectionStart;
 const typed=units(state.typedText);
 const fragment=document.createDocumentFragment();
 typed.forEach(char=>{
  const span=document.createElement('span');span.className='typed-char';
  span.textContent=char;fragment.append(span);
 });
 elements.typedDisplay.replaceChildren(fragment);
 input.value=state.typedText;
 if(hadFocus){
  const start=testConfig?.arrowKeysAllowed
   ?Math.min(selectionStart,state.typedText.length)
   :state.typedText.length;
  const end=testConfig?.arrowKeysAllowed
   ?Math.min(selectionEnd,state.typedText.length)
   :start;
  input.setSelectionRange(start,end);
  if(!testConfig?.arrowKeysAllowed||end===state.typedText.length){
   input.scrollTop=input.scrollHeight;
   elements.typedDisplay.scrollTop=input.scrollTop;
  }
 }
}
function calculateResults(){
 return evaluateTyping({
  expectedText:passageContent,
  typedText:state.typedText,
  elapsedSeconds:state.elapsedTime,
  evaluationMode:testConfig.evaluationMode,
  errorPenalty:testConfig.errorPenalty,
  maxErrors:testConfig.maxErrors,
  requiredNetWPM:testConfig.requiredNetWPM,
  minAccuracy:testConfig.minAccuracy
 });
}
function updateStats(){
 const typedLength=units(state.typedText).length;
 const progress=Math.min(100,(typedLength/Math.max(1,units(passageContent).length))*100);
 elements.progressFill.style.width=progress+'%';
 elements.progressText.textContent=Math.round(progress)+'% complete';
 const active=displayMode==='paper-to-screen'?null:activeReferenceWordRange();
 if(elements.wordProgress){
  const current=active?active.index+1:Math.min(passageWordRanges.length,lastMappedExpectedIndex+2);
  elements.wordProgress.textContent='Word '+Math.max(1,current)+' of '+Math.max(1,passageWordRanges.length);
 }
 // During the attempt, keep the configured live-feedback policy. Always show
 // the final metrics once the attempt has been submitted.
 if(state.status!=='finished')return;
 const result=calculateResults();
 elements.grossWpm.textContent=String(result.grossWPM);
 elements.netWpm.textContent=String(result.netWPM);
 elements.accuracy.textContent=result.accuracy+'%';
 if(testConfig.showErrorsLive)elements.errors.textContent=String(result.errorCount);
 elements.accuracy.className='stat-value'+(result.accuracy<testConfig.minAccuracy?' danger':result.accuracy<Math.min(100,testConfig.minAccuracy+5)?' warning':' success');
}
function startTimer(){
 if(state.timerInterval||state.status!=='running')return;
 state.startTime=Date.now()-state.elapsedTime*1000;
 state.timerInterval=setInterval(()=>{
  state.elapsedTime=Math.floor((Date.now()-state.startTime)/1000);
  if(mode==='practice'){
   elements.timerValue.textContent=formatTime(state.elapsedTime);
   elements.timerValue.className='timer-value';
  }else{
   const remaining=Math.max(0,testConfig.duration-state.elapsedTime);
   elements.timerValue.textContent=formatTime(remaining);
   elements.timerValue.className='timer-value'+(remaining<=60?' danger':remaining<=180?' warning':'');
   if(remaining<=0){updateStats();finishTest();return;}
  }
  updateStats();
 },250);
}
function pauseTimer(){if(state.timerInterval){clearInterval(state.timerInterval);state.timerInterval=null;}}
async function startTest(){
 if(state.status!=='ready')return;
 elements.confirmStart.disabled=true;
 try{
  const response=await api('/api/practice/sessions',{method:'POST',body:JSON.stringify({passageId:testConfig.passageId,passageNumber:testConfig.passageNumber,examProfileId:testConfig.profileId})});
  state.sessionId=response.session.id;
  state.sessionSaved=false;state.resultSaved=false;state.status='running';
  hideStartModal();elements.typingInput.readOnly=false;elements.typingInput.placeholder='';
  elements.inputWrapper.classList.add('active');elements.header.classList.add('running');
  elements.typingInput.focus({preventScroll:true});renderTyped();
  toast(mode==='practice'?'Free practice is ready. Click the typing box and begin.':'Timed exam is ready. Click the typing box and begin; the timer starts with your first character.');
 }catch(error){toast(error.message||'Could not start the typing session.');}
 finally{elements.confirmStart.disabled=false;}
}
function pauseTest(){
 if(state.status!=='running'||!state.startTime)return;
 state.status='paused';pauseTimer();
 elements.pauseOverlay.hidden=false;elements.pauseOverlay.setAttribute('aria-hidden','false');
 $('pause-timer').textContent=(mode==='practice'?'Elapsed: ':'Time remaining: ')+formatTime(mode==='practice'?state.elapsedTime:Math.max(0,testConfig.duration-state.elapsedTime));
 document.body.style.overflow='hidden';
}
function resumeTest(){
 if(state.status!=='paused')return;state.status='running';elements.pauseOverlay.hidden=true;elements.pauseOverlay.setAttribute('aria-hidden','true');document.body.style.overflow='';
 if(state.startTime)startTimer();elements.typingInput.focus();
}
async function saveResult(result){
 if(!state.sessionId)throw new Error('No practice session is linked to this test.');
 if(!state.sessionSaved){
  const sessionPayload={grossWPM:result.grossWPM,netWPM:result.netWPM,accuracy:result.accuracy,errors:result.errorCount,typedText:state.typedText,inputMetrics:{...state.inputMetrics,displayMode,attemptMode:mode},status:'completed'};
  await api('/api/practice/sessions/'+state.sessionId,{method:'PATCH',body:JSON.stringify(sessionPayload)});
  state.sessionSaved=true;
 }
 await api('/api/results',{method:'POST',body:JSON.stringify({
  examinationProfileId:testConfig.profileId,examinationCode:testConfig.examCode,
  passageId:testConfig.passageId,passageNumber:testConfig.passageNumber,
  grossWPM:result.grossWPM,netWPM:result.netWPM,accuracy:result.accuracy,
  errors:result.errorCount,qualification:result.qualified?'Qualified':'Not Qualified',
  timeTaken:Math.max(1,Math.round(result.elapsed)),source:mode,sessionId:state.sessionId
 })});
 state.resultSaved=true;
}
async function finishTest(){
 if(state.status==='finished'||state.status==='loading')return;
 if(!state.startTime){state.elapsedTime=Math.max(1,state.elapsedTime);state.startTime=Date.now()-state.elapsedTime*1000;}
 else if(state.status!=='paused')state.elapsedTime=Math.max(1,Math.floor((Date.now()-state.startTime)/1000));
 if(mode!=='practice')state.elapsedTime=Math.min(testConfig.duration,state.elapsedTime);
 state.status='finished';state.endTime=Date.now();pauseTimer();
 const result=calculateResults();
 const analysis=analyzeTyping(passageContent,state.typedText);
 state.finishedAnalysis=analysis;state.finishedResults=result;
 renderTypingAnalysis($('result-analysis'),analysis,passageContent,state.typedText,{...state.inputMetrics,displayMode,attemptMode:mode});
 updateStats();showEndModal(result);
 elements.typingInput.readOnly=true;elements.inputWrapper.classList.remove('active');
 const status=$('result-save-status');status.textContent='Saving your result…';status.dataset.kind='info';
 try{await saveResult(result);status.textContent='Result saved to your account.';status.dataset.kind='success';}
 catch(error){status.textContent='Result could not be saved: '+error.message+' You can retry below.';status.dataset.kind='error';$('retry-result-save').hidden=false;}
}
function showEndModal(result){
 elements.endModalOverlay.hidden=false;elements.endModalOverlay.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
 $('final-gross-wpm').textContent=result.grossWPM;$('final-net-wpm').textContent=result.netWPM;$('final-accuracy').textContent=result.accuracy+'%';$('final-errors').textContent=result.errorCount;
 const badge=$('qualification-badge');badge.textContent=result.qualified?'Qualified':'Not Qualified';badge.className='qualification-badge '+(result.qualified?'success':'danger');
 const list=$('requirements-list');list.replaceChildren();
 Object.entries(result.requirements).forEach(([key,item])=>{
  const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key==='netWPM'?'Minimum Net WPM':key==='accuracy'?'Minimum Accuracy':'Maximum Errors';
  dd.textContent=String(item.achieved)+' / '+String(item.required)+' '+(item.met?'✓ Met':'✗ Not met');list.append(dt,dd);
 });
}
async function retrySave(){
 if(!state.finishedResults)return;const button=$('retry-result-save');button.disabled=true;
 try{await saveResult(state.finishedResults);$('result-save-status').textContent='Result saved to your account.';$('result-save-status').dataset.kind='success';button.hidden=true;}
 catch(error){$('result-save-status').textContent='Save failed: '+error.message;}
 finally{button.disabled=false;}
}
function hideEndModal(){elements.endModalOverlay.hidden=true;elements.endModalOverlay.setAttribute('aria-hidden','true');document.body.style.overflow='';}
function resetTest(){
 pauseTimer();state.status='ready';state.startTime=null;state.endTime=null;state.elapsedTime=0;state.typedText='';state.keystrokes=[];state.sessionId=null;state.sessionSaved=false;state.resultSaved=false;state.finishedResults=null;state.finishedAnalysis=null;state.inputMetrics={textInputEvents:0,backspacePresses:0,deletePresses:0,enterPresses:0,tabPresses:0};liveAlignmentDirty=true;
 elements.timerValue.textContent=formatTime(testConfig.duration);elements.timerValue.className='timer-value';elements.grossWpm.textContent='—';elements.netWpm.textContent='—';elements.accuracy.textContent='—';elements.errors.textContent='—';
 elements.progressFill.style.width='0%';elements.progressText.textContent='0% complete';elements.typingInput.readOnly=true;elements.inputWrapper.classList.remove('active');elements.header.classList.remove('running');
 $('result-save-status').textContent='';$('retry-result-save').hidden=true;renderPassage();renderTyped();updateStats();
}
async function abandonSession(){
 if(!state.sessionId||state.status==='finished'||state.sessionSaved)return;
 try{await api('/api/practice/sessions/'+state.sessionId,{method:'PATCH',body:JSON.stringify({status:'abandoned'})});}catch{}
}
function exitTest(){
 if(state.status==='running'||state.status==='paused'){
  if(!confirm('Exit this test? The current attempt will be marked as abandoned.'))return;
 }
 pauseTimer();state.status='abandoning';
 abandonSession().finally(()=>{location.assign('/passages?profileId='+encodeURIComponent(testConfig.profileId));});
}
function recordTextInput(previousValue,nextValue){
 if(units(nextValue).length>units(previousValue).length)state.inputMetrics.textInputEvents+=1;
}
function handleKeydown(event){
 if(state.status!=='running'||event.isComposing||state.isComposing)return;
 if(event.ctrlKey||event.metaKey){
  if(testConfig.pasteDisabled&&['c','v','x','a'].includes(event.key.toLowerCase())){event.preventDefault();toast('Copy, paste and cut are disabled for this test.');}
  return;
 }
 if(event.key==='Backspace'){
  if(!testConfig.backspaceAllowed){event.preventDefault();return;}
  state.inputMetrics.backspacePresses+=1;
  if(testConfig.arrowKeysAllowed)return;
  event.preventDefault();
  if(state.typedText.length){state.typedText=units(state.typedText).slice(0,-1).join('');liveAlignmentDirty=true;renderPassage();renderTyped();updateStats();}
  return;
 }
 if(event.key==='Delete'){
  if(!testConfig.deleteAllowed||!testConfig.arrowKeysAllowed)event.preventDefault();
  else state.inputMetrics.deletePresses+=1;
  return;
 }
 if(event.key.startsWith('Arrow')){if(!testConfig.arrowKeysAllowed)event.preventDefault();return;}
 if(event.key==='Tab'){event.preventDefault();if(!state.startTime)startTimer();state.inputMetrics.tabPresses+=1;state.inputMetrics.textInputEvents+=1;state.typedText+='\t';liveAlignmentDirty=true;renderPassage();renderTyped();updateStats();return;}
 if(event.key==='Enter'){event.preventDefault();if(!state.startTime)startTimer();state.inputMetrics.enterPresses+=1;state.inputMetrics.textInputEvents+=1;state.typedText+='\n';liveAlignmentDirty=true;renderPassage();renderTyped();updateStats();return;}
 if(event.key.length===1&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
  if(testConfig.arrowKeysAllowed)return;
  event.preventDefault();if(!state.startTime)startTimer();state.inputMetrics.textInputEvents+=1;state.typedText+=event.key;renderPassage();renderTyped();updateStats();
 }
}
function handleCompositionStart(){state.isComposing=true;}
function handleCompositionEnd(event){
 state.isComposing=false;
 liveAlignmentDirty=true;
 if(testConfig?.arrowKeysAllowed){if(!state.startTime)startTimer();state.typedText=elements.typingInput.value;renderPassage();renderTyped();updateStats();return;}
 if(event.data){if(!state.startTime)startTimer();state.inputMetrics.textInputEvents+=1;state.typedText+=event.data;renderPassage();renderTyped();updateStats();}
}
function handleInput(event){
 if(state.status!=='running'||state.isComposing)return;
 const value=event.target.value;
 if(testConfig.arrowKeysAllowed){
  if(value!==state.typedText){
   if(!value.startsWith(state.typedText)||/\s/u.test(value.slice(state.typedText.length)))liveAlignmentDirty=true;
   if(!state.startTime)startTimer();recordTextInput(state.typedText,value);state.typedText=value;renderPassage();renderTyped();updateStats();
  }
  return;
 }
 if(value.startsWith(state.typedText)&&value.length>state.typedText.length){
  if(/\s/u.test(value.slice(state.typedText.length)))liveAlignmentDirty=true;
  if(!state.startTime)startTimer();recordTextInput(state.typedText,value);state.typedText=value;renderPassage();renderTyped();updateStats();
 }else if(value!==state.typedText){event.target.value=state.typedText;liveAlignmentDirty=true;}
}
async function loadTest(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}
 if(!Number.isSafeInteger(profileId)||profileId<=0||!Number.isSafeInteger(passageId)||passageId<=0){showSplash('Passage not selected','Open a passage from your examination profile to start a test.');return;}
 try{
  const data=await api('/api/practice/passages/'+passageId+'?profileId='+profileId);
  passage=data.passage;passageContent=passage.content;
  resetLiveWordAligner();
  try {
   const stored=typeof passage.formatter_config==='string'?JSON.parse(passage.formatter_config||'{}'):(passage.formatter_config||{});
   passageFormatter={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,containerWidth:1180,...stored};
  } catch { passageFormatter={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,fontFamily:'auto',containerWidth:1180}; }
  applyPassageFormatter();
  testConfig={
   profileId:Number(passage.profile_id),passageId:Number(passage.id),passageNumber:Number(passage.passage_number),
   examCode:passage.exam_code,examName:passage.exam_name,passageTitle:passage.title,language:passage.language,
   duration:Math.max(60,Number(passage.duration_minutes||10)*60),requiredNetWPM:Number(passage.passing_wpm||0),
   minAccuracy:Number(passage.passing_accuracy||0),maxErrors:passage.max_errors===null?null:Number(passage.max_errors),
   backspaceAllowed:Number(passage.backspace_allowed)!==0,deleteAllowed:Number(passage.delete_allowed)===1,
   arrowKeysAllowed:Number(passage.arrow_keys_allowed)===1,pasteDisabled:Number(passage.paste_disabled)!==0,
   showErrorsLive:Number(passage.show_errors_live)!==0,evaluationMode:passage.evaluation_mode==='word'?'word':'character',
   errorPenalty:Number(passage.error_penalty??1)
  };
  setModalConfig();applyTypingMode(mode==='practice'?'practice':'exam');applyDisplayMode(displayMode);state.status='ready';hideSplash();renderPassage();renderTyped();updateStats();
  $('result-save-status').textContent='';$('retry-result-save').hidden=true;
  showStartModal();
 }catch(error){showSplash('Unable to load this typing test',error.message||'The passage could not be loaded for this examination profile.');}
}
elements.confirmStart.addEventListener('click',startTest);
document.querySelectorAll('input[name="typing-mode"]').forEach(input=>input.addEventListener('change',()=>applyTypingMode(input.value)));
document.querySelectorAll('input[name="display-mode"]').forEach(input=>input.addEventListener('change',()=>applyDisplayMode(input.value)));
async function downloadReferenceSheet(button){
 if(!passage||!testConfig)return;
 const previous=button?.textContent;
 if(button){button.disabled=true;button.textContent='Preparing A4 sheet…';}
 try{await downloadPassageA4Pdf(passage,{exam_name:testConfig.examName});}
 catch(error){toast(error.message||'Could not prepare the A4 reference sheet.');}
 finally{if(button){button.disabled=false;button.textContent=previous||'Download A4 reference';}}
}
if(elements.downloadPaper)elements.downloadPaper.addEventListener('click',()=>downloadReferenceSheet(elements.downloadPaper));
if(elements.downloadPaperActive)elements.downloadPaperActive.addEventListener('click',()=>downloadReferenceSheet(elements.downloadPaperActive));
if(elements.finishPractice)elements.finishPractice.addEventListener('click',()=>{
 const selected=document.querySelector('input[name="typing-mode"]:checked')?.value;
 if(mode!=='practice'||selected!=='practice'){
  toast('Finish Practice is available only in Free Practice mode.');
  return;
 }
 if(!['running','paused'].includes(state.status)){
  toast('Start free practice before finishing the session.');
  return;
 }
 finishTest();
});
elements.cancelStart.addEventListener('click',()=>{hideStartModal();location.assign('/passages?profileId='+profileId);});
elements.resumeBtn.addEventListener('click',resumeTest);elements.endTestBtn.addEventListener('click',finishTest);
elements.retakeTest.addEventListener('click',()=>{hideEndModal();resetTest();showStartModal();});
elements.exitToDashboard.addEventListener('click',()=>{hideEndModal();location.assign('/dashboard');});
elements.exitBtn.addEventListener('click',exitTest);
elements.fullscreenBtn.addEventListener('click',async()=>{try{if(!document.fullscreenElement)await layout.requestFullscreen();else await document.exitFullscreen();}catch(error){toast('Full-screen mode is unavailable in this browser.');}});
elements.typingInput.addEventListener('keydown',handleKeydown);
elements.typingInput.addEventListener('compositionstart',handleCompositionStart);
elements.typingInput.addEventListener('compositionend',handleCompositionEnd);
elements.typingInput.addEventListener('input',handleInput);
elements.typingInput.addEventListener('paste',event=>{if(testConfig?.pasteDisabled)event.preventDefault();});
elements.typingInput.addEventListener('copy',event=>{if(testConfig?.pasteDisabled)event.preventDefault();});
elements.typingInput.addEventListener('cut',event=>{if(testConfig?.pasteDisabled)event.preventDefault();});
elements.typingInput.addEventListener('contextmenu',event=>event.preventDefault());
elements.inputWrapper.addEventListener('click',()=>{if(state.status==='running')elements.typingInput.focus({preventScroll:true});});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(state.status==='running'&&state.startTime)pauseTest();else if(state.status==='paused')resumeTest();}});
window.addEventListener('beforeunload',event=>{if(state.status==='running'||state.status==='paused'){event.preventDefault();event.returnValue='';}});

const style=document.createElement('style');style.textContent='.test-boot-screen{position:fixed;inset:0;z-index:3000;display:grid;place-items:center;padding:24px;background:#f4f7fc}.test-boot-card{width:min(520px,100%);padding:30px;border:1px solid #e1e8f2;border-radius:18px;background:#fff;box-shadow:0 20px 60px rgba(16,35,68,.12)}.test-boot-card h1{margin:8px 0;color:#102344;font:600 30px "IBM Plex Sans Condensed",sans-serif}.test-boot-card p{color:#61728a;line-height:1.7}.test-boot-eyebrow{color:#2563eb;font-size:10px;font-weight:700;letter-spacing:1.2px}.test-save-status{margin-top:14px;padding:10px 12px;border-radius:8px;background:#f5f8fd;color:#5b6d84;font-size:12px}.test-save-status[data-kind=success]{background:#edf8f1;color:#176b45}.test-save-status[data-kind=error]{background:#fff2f1;color:#a22c28}';
document.head.append(style);
const saveStatus=document.createElement('p');saveStatus.id='result-save-status';saveStatus.className='test-save-status';saveStatus.setAttribute('role','status');
const retry=document.createElement('button');retry.id='retry-result-save';retry.type='button';retry.className='btn btn-outline btn-sm';retry.textContent='Retry saving result';retry.hidden=true;
$('result-summary').append(saveStatus,retry);
$('retry-result-save').addEventListener('click',retrySave);
layout.hidden=true;showSplash('Loading your typing test','Retrieving the published passage and examination rules.');
loadTest();
window.TypingTest={state,get config(){return testConfig;},get passage(){return passageContent;},get displayMode(){return displayMode;},startTest,finishTest,calculateResults,analyzeTyping};
})();