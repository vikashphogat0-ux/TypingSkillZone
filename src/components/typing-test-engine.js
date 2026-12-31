import { getPracticeInputPolicy, resolvePracticeDisplayMode, getInputModeForDisplayMode } from '../practice-profile-policy.js?v=tsz-profile-policy-20261228-r2';
import { resolveTimedSessionPolicy } from '../timed-session-policy.js';
import { isCompleteRetypePass } from '../retype-policy.js';
import { evaluateTyping, analyzeTyping, createLiveWordAligner, countKeystrokes } from '../typing-evaluator.js?v=tsz-simulator-20261228-codepoint-strokes-r2';
import { getAiimsCreProfile, evaluateAiimsCreTyping, applyAiimsCreQualification } from '../aiims-cre-config.js?v=aiims-cre-20261228-aiims-omissions-r7';
import { getAhcTypingProfile, evaluateAhcTyping } from '../ahc-typing-config.js?v=ahc-20261228-scoring-r3';
import { getDelhiPoliceHcmProfile, evaluateDelhiPoliceHcmTyping } from '../delhi-police-hcm-config.js?v=delhi-hcm-20261212-v1';
import { getUpPoliceTypingProfile, evaluateUpPoliceTyping } from '../up-police-typing-config.js?v=up-police-20261228-full-half-r1';
import { getDelhiPoliceAwotpoProfile, evaluateDelhiPoliceAwotpoTyping } from '../delhi-police-awotpo-config.js?v=delhi-awotpo-20251224-v1';
import { getNativeExamProfile, evaluateNativeExamTyping } from '../native-exam-profiles.js?v=native-ready-20261228-ssc-stroke-audit-r5';
import { renderTypingAnalysis } from './typing-analysis-view.js?v=tsz-results-20261231-authoritative-errors-r16';
import { downloadPassageA4Pdf } from './passage-pdf.js?v=tsz-pdf-20261231-r9';
(() => {
'use strict';
const $=id=>document.getElementById(id);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const params=new URLSearchParams(location.search);
const profileId=Number(params.get('profileId'));
const passageId=Number(params.get('passageId'));
const requestedMock=params.get('mode')==='mock';
let mode=requestedMock?'mock':'exam';
let displayMode=['screen-to-screen','highlighted','paper-to-screen'].includes(params.get('displayMode'))?params.get('displayMode'):'screen-to-screen';
const layout=$('test-layout');
const state={status:'loading',startTime:null,endTime:null,elapsedTime:0,timerInterval:null,serverClockOffset:0,typedText:'',completedPasses:[],isComposing:false,sessionId:null,serverStartPromise:null,sessionSaved:false,resultSaved:false,savedResultId:null,authoritativeScore:null,finishedResults:null,finishedAnalysis:null,inputMetrics:{textInputEvents:0,backspacePresses:0,deletePresses:0,enterPresses:0,tabPresses:0,retypePasses:0}};
let passageContent='';let cachedPassageUnitLength=0;let engineScrollRaf=null;let typedScrollRaf=null;const scheduleEngineScroll=node=>{if(engineScrollRaf)cancelAnimationFrame(engineScrollRaf);engineScrollRaf=requestAnimationFrame(()=>{engineScrollRaf=null;if(node&&node.isConnected)node.scrollIntoView({block:'nearest',behavior:'auto'});});};
let testConfig=null;
let lastRetypeCheckText=null;
let retypeReady=false;
let retypePassageButton=null;
let inputPolicy={examMode:'screen-to-screen',allowedModes:['screen-to-screen'],userMayChoose:false};
let practiceDisplayExam=null;
let passage=null;
let passageFormatter={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,fontFamily:'auto',containerWidth:1180};
let passageWordRanges=[];
let passageWordElements=[];
let liveWordAligner=null;
let liveCompletedWords=[];
let liveAlignmentRevision=0;
let displayedAlignmentRevision=-1;
let renderedPassageContent=null;
let lastActivePassageWordIndex=-1;
const elements={
 layout,header:$('test-header'),examName:$('test-exam-name'),passageTitle:$('test-passage-title'),keyboardLayout:$('test-keyboard-layout'),
 passageArea:$('passage-area'),paperNotice:$('paper-to-screen-notice'),
 timerValue:$('timer-value'),timerLabel:$('timer-label'),testStats:$('test-stats'),grossWpm:$('gross-wpm'),netWpm:$('net-wpm'),accuracy:$('accuracy'),errors:$('errors'),
 submitTest:$('submit-test-btn'),downloadPaper:$('download-paper-reference'),downloadPaperActive:$('download-paper-reference-active'),
 displayModeBadge:$('passage-display-mode-badge'),wordProgress:$('word-progress'),
 liveWordStatus:$('typing-live-status'),typedWordCount:$('typed-word-count'),
 passageContainer:$('passage-container'),passageSheetExam:$('passage-sheet-exam'),passageSheetTitle:$('passage-sheet-title'),
 passageSheetNumber:$('passage-sheet-number'),passageSheetRecordId:$('passage-sheet-record-id'),passageSheetWordCount:$('passage-sheet-word-count'),passageSheetCharacterCount:$('passage-sheet-character-count'),
 typingInput:$('typing-input'),typedDisplay:$('typed-display'),inputWrapper:$('input-wrapper'),
 progressFill:$('progress-fill'),progressText:$('progress-text'),startModalOverlay:$('start-modal-overlay'),
 endModalOverlay:$('end-modal-overlay'),pauseOverlay:$('pause-overlay'),confirmStart:$('confirm-start'),
 cancelStart:$('cancel-start'),resumeBtn:$('resume-btn'),endTestBtn:$('end-test-btn'),retakeTest:$('retake-test'),
 exitToDashboard:$('exit-to-dashboard'),exitBtn:$('exit-btn'),fullscreenBtn:$('fullscreen-btn'),
 inputHints:$('input-hints'),backspaceHint:$('backspace-hint'),pasteHint:$('paste-hint'),
};
// Keep the existing submit action in the workspace footer, matching exam-room layouts.
const examActionFooter=$('.input-footer');
if(examActionFooter&&elements.submitTest)examActionFooter.append(elements.submitTest);
if(examActionFooter&&elements.submitTest){
 retypePassageButton=document.createElement('button');
 retypePassageButton.type='button';
 retypePassageButton.className='btn btn-secondary';
 retypePassageButton.textContent='Retype passage from beginning';
 retypePassageButton.hidden=true;
 examActionFooter.insertBefore(retypePassageButton,elements.submitTest);
 retypePassageButton.addEventListener('click',()=>{
  if(state.status!=='running'||!testConfig?.retypeAllowed)return;
  const check=analyzeTyping(passageContent,state.typedText);
  if(!isCompleteRetypePass(check)){
   toast('Complete the full passage, including the final word, before restarting it.');
   return;
  }
  if(state.completedPasses.length>=10){toast('The maximum number of passage re-entries has been reached.');return;}
  state.completedPasses.push(state.typedText.trimEnd());
  state.typedText='';
  state.inputMetrics.retypePasses=state.completedPasses.length;
  lastRetypeCheckText=null;retypeReady=false;
  resetLiveWordAligner();renderPassage();renderTyped();updateStats();
  elements.typingInput.focus();
  toast('Passage restarted. The original 10-minute timer continues.');
 });
}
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
function apiErrorMessage(data,status){
 const raw=data?.error??data?.message;
 if(typeof raw==='string'&&raw.trim())return raw;
 if(raw&&typeof raw==='object'){
  if(typeof raw.message==='string'&&raw.message.trim())return raw.message;
  if(Array.isArray(raw.issues)&&raw.issues.length){
   return raw.issues.map(issue=>{
    const path=Array.isArray(issue.path)&&issue.path.length?' ('+issue.path.join('.')+')':'';
    return String(issue.message||'Invalid request')+path;
   }).join('; ');
  }
  try{return JSON.stringify(raw);}catch{}
 }
 return 'Request failed with status '+status;
}
async function api(url,options={}){
 const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(apiErrorMessage(data,response.status));error.status=response.status;throw error;}
 return data;
}
const segmenter=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
const units=text=>segmenter?Array.from(segmenter.segment(text),item=>item.segment):Array.from(text);
function formatTime(seconds){const s=Math.max(0,Math.floor(seconds));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function setModalConfig(){
 elements.examName.textContent=testConfig.examName;
 elements.passageTitle.textContent='Passage '+testConfig.passageNumber+' · '+testConfig.passageTitle;
 if(elements.keyboardLayout){elements.keyboardLayout.textContent=testConfig.keyboardLayout?'Keyboard: '+testConfig.keyboardLayout:'';elements.keyboardLayout.hidden=!testConfig.keyboardLayout;}
 renderPassageSheetInfo();
 $('modal-exam-name').textContent=testConfig.examName;
 $('modal-passage-title').textContent='Passage '+testConfig.passageNumber+' · '+testConfig.passageTitle;
 $('timer-value').textContent=formatTime(testConfig.duration);
 const values=[
  formatTime(testConfig.duration),testConfig.language,
  testConfig.delhiPoliceAwotpo?'Simulator default: allowed (official editing rule not specified)':testConfig.backspaceAllowed?'Allowed':'Not allowed',
  testConfig.delhiPoliceAwotpo?'No official error cutoff; errors are diagnostic only':testConfig.delhiPoliceHcm?'Whole-word · 1 WPM deducted per affected word':testConfig.aiimsCre?'Full + half mistake scoring':(testConfig.evaluationMode==='word'?'Whole-word':'Character-level'),
  testConfig.speedRequirementLabel || (testConfig.aiimsCre&&testConfig.requiredNetWPM===0?'No WPM threshold':testConfig.requiredNetWPM+' WPM'),
  testConfig.delhiPoliceAwotpo?'Qualifying only · no typing marks':testConfig.delhiPoliceHcm?'25 marks · minimum 10':testConfig.aiimsCre?'Formula-based':testConfig.nativeExam
   ? (testConfig.nativeExamConfig.errorRelaxationPercentage!=null?testConfig.nativeExamConfig.errorRelaxationPercentage+'% mistakes ignored'
     :testConfig.nativeExamConfig.errorAllowancePercentage!=null?testConfig.nativeExamConfig.errorAllowancePercentage+'% errors allowed'
     :testConfig.nativeExamConfig.errorLimitsByCategory?'Category-based error limit':'Correct-speed gate; no separate error ceiling')
   :testConfig.minAccuracy+'%'
 ];
 document.querySelectorAll('.config-list dd').forEach((node,index)=>{if(values[index]!==undefined)node.textContent=values[index];});
 elements.backspaceHint.hidden=false;
 elements.backspaceHint.lastChild.textContent=testConfig.backspaceAllowed?' allowed':' disabled';
 elements.pasteHint.hidden=false;
 elements.pasteHint.lastChild.textContent=testConfig.pasteDisabled?' disabled':' allowed';
}

function applyTypingMode(){
 mode=requestedMock?'mock':'exam';
 if(elements.testStats)elements.testStats.hidden=true;
 if(elements.timerLabel)elements.timerLabel.textContent='Time remaining';
 elements.timerValue.textContent=formatTime(testConfig.duration);
 const values=document.querySelectorAll('.config-list dd');
 if(values[0])values[0].textContent=formatTime(testConfig.duration);
 if(values[4])values[4].textContent=testConfig.speedRequirementLabel||testConfig.requiredNetWPM+' WPM';
 elements.confirmStart.textContent='Start '+(displayMode==='paper-to-screen'?'Paper-to-Screen':'Screen-to-Screen')+' timed practice';
 $('start-modal-title').textContent=inputPolicy.userMayChoose?'Choose permitted typing interface':'Confirm examination pattern';
 const modeDescription=$('typing-mode-description');
 if(modeDescription)modeDescription.textContent='Timed exam uses the examination duration and qualification rules. The countdown begins with your first keystroke.';
 if(elements.submitTest)elements.submitTest.textContent='Submit Test';
 applyDisplayMode(displayMode);
}
function applyDisplayMode(value){
 displayMode=resolvePracticeDisplayMode(practiceDisplayExam||passage||{input_mode:inputPolicy.examMode},value);
 const picker=$('.display-mode-picker');
 const allowedDisplayModes=[];
 document.querySelectorAll('input[name="display-mode"]').forEach(radio=>{
  const requiredInputMode=getInputModeForDisplayMode(radio.value);
  const allowed=Boolean(requiredInputMode&&inputPolicy.allowedModes.includes(requiredInputMode));
  radio.closest('label').hidden=!allowed;
  radio.disabled=!allowed;
  if(allowed)allowedDisplayModes.push(radio.value);
 });
 if(picker){picker.hidden=allowedDisplayModes.length<=1;picker.setAttribute('aria-hidden',String(picker.hidden));}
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
  'paper-to-screen':'PAPER TO SCREEN',
  unhighlighted:'UNHIGHLIGHTED MODE'
 };
 if(elements.displayModeBadge){
  elements.displayModeBadge.textContent='Language: '+String(testConfig?.language||passage?.language||'English');
  elements.displayModeBadge.dataset.mode=displayMode;
 }
 const descriptions={
  'screen-to-screen':'Reference passage above; typing area below. Word position follows your typed sequence.',
  highlighted:'The active reference word follows the aligned word sequence. Detailed errors appear after submission.',
  'paper-to-screen':'The reference passage is hidden while typing. Download or print the A4 sheet; the same full error map appears after submission.',
  unhighlighted:'Reference passage remains visible without word or error highlighting; automatic passage scrolling is disabled.'
 };
 const description=$('display-mode-description');
 if(description)description.textContent=descriptions[displayMode];
 const confirm=$('confirm-start');
 if(confirm)confirm.textContent='Start '+({ 'screen-to-screen':'Screen-to-Screen','highlighted':'Highlighted','paper-to-screen':'Paper-to-Screen',unhighlighted:'Unhighlighted' }[displayMode]||'selected interface');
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
  'times-new-roman':'"Times New Roman",Times,serif',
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
 let match,graphemeCursor=0,sourceCursor=0;
 while((match=matcher.exec(source))){
  graphemeCursor+=units(source.slice(sourceCursor,match.index)).length;
  const start=graphemeCursor;
  graphemeCursor+=units(match[0]).length;
  words.push({
   index:words.length,start,end:graphemeCursor,text:match[0],
   sourceStart:match.index,sourceEnd:matcher.lastIndex
  });
  sourceCursor=matcher.lastIndex;
 }
 return words;
}
function resetLiveWordAligner(){
 passageWordElements.forEach(element=>element.classList.remove('correct','error','partial','extra','typing-error','current','current-word'));
 liveWordAligner=createLiveWordAligner(passageContent);
 liveCompletedWords=[];
 liveAlignmentRevision+=1;
 displayedAlignmentRevision=-1;
 lastActivePassageWordIndex=-1;
 passageWordRanges=buildPassageWordRanges(passageContent);
}
function syncLiveWordAligner(){
 const completed=String(state.typedText||'').match(/\S+(?=\s)/gu)||[];
 let samePrefix=completed.length>=liveCompletedWords.length;
 if(samePrefix){
  for(let index=0;index<liveCompletedWords.length;index++){
   if(completed[index]!==liveCompletedWords[index]){samePrefix=false;break;}
  }
 }
 if(!samePrefix){
  liveWordAligner=createLiveWordAligner(passageContent);
  liveCompletedWords=[];
  liveAlignmentRevision+=1;
  displayedAlignmentRevision=-1;
 }
 if(completed.length>liveCompletedWords.length){
  for(let index=liveCompletedWords.length;index<completed.length;index++){
   liveWordAligner.append(completed[index]);
  }
  liveAlignmentRevision+=1;
 }
 liveCompletedWords=completed;
}
function normalizeLiveWord(value){
 return String(value||'').replace(/[\p{P}\p{S}]/gu,'').replace(/\s+/gu,'').toLocaleLowerCase();
}
function updatePassageWordStates(){
 if(!passageWordElements.length)return;
 // Never expose live correctness or error feedback during an active attempt.
 // The result view may render the configured error treatment after submission.
 if(state.status!=='finished'){
  if(elements.liveWordStatus)elements.liveWordStatus.hidden=true;
  if(elements.wordProgress)elements.wordProgress.hidden=false;
  const referenceCursor=liveWordAligner?.getCurrentExpectedIndex?.()??liveCompletedWords.length;
  const activeIndex=referenceCursor<passageWordElements.length?referenceCursor:-1;
  if(lastActivePassageWordIndex!==activeIndex){
   if(lastActivePassageWordIndex>=0&&passageWordElements[lastActivePassageWordIndex]){
    passageWordElements[lastActivePassageWordIndex].classList.remove('current','current-word','typing-error');
   }
   if(activeIndex>=0){
    passageWordElements[activeIndex].classList.add('current','current-word');
    if(displayMode!=='paper-to-screen')scheduleEngineScroll(passageWordElements[activeIndex]);
   }
   lastActivePassageWordIndex=activeIndex;
  }
  if(elements.wordProgress){
   const position=activeIndex>=0?activeIndex+1:passageWordElements.length;
   elements.wordProgress.textContent='Word '+Math.max(1,position)+' of '+Math.max(1,passageWordElements.length);
  }
  return;
 }
 // Live-feedback restrictions end with the attempt. The completed result always
 // renders the transcript comparison and word-level error treatment.
 if(elements.liveWordStatus)elements.liveWordStatus.hidden=false;
 if(elements.wordProgress)elements.wordProgress.hidden=false;
 const states=liveWordAligner?.getWordStates?.()||[];
 if(displayedAlignmentRevision!==liveAlignmentRevision){
  passageWordElements.forEach(element=>element.classList.remove('correct','error','partial','extra','typing-error'));
  states.forEach(entry=>{
   if(entry.expectedIndex<0)return;
   const endIndex=entry.expectedIndexEnd??entry.expectedIndex;
   for(let wordIndex=entry.expectedIndex;wordIndex<=endIndex;wordIndex++){
    const element=passageWordElements[wordIndex];
    if(!element)continue;
    element.classList.add(
     entry.status==='correct'?'correct':entry.status==='partial'?'partial':'error'
    );
   }
  });
  displayedAlignmentRevision=liveAlignmentRevision;
 }
 const referenceCursor=liveWordAligner?.getCurrentExpectedIndex?.()??liveCompletedWords.length;
 const activeIndex=referenceCursor<passageWordElements.length?referenceCursor:-1;
 if(lastActivePassageWordIndex!==activeIndex){
  if(lastActivePassageWordIndex>=0&&passageWordElements[lastActivePassageWordIndex]){
   passageWordElements[lastActivePassageWordIndex].classList.remove('current','current-word','typing-error');
  }
  if(activeIndex>=0){
   const active=passageWordElements[activeIndex];
   active.classList.add('current','current-word');
   if(displayMode!=='paper-to-screen')scheduleEngineScroll(active);
  }
  lastActivePassageWordIndex=activeIndex;
 }
 if(activeIndex>=0){
  const active=passageWordElements[activeIndex];
  const hasSeparator=/\s$/u.test(String(state.typedText||''));
  let typedTail=hasSeparator?'':(String(state.typedText||'').match(/\S+$/u)?.[0]||'');
  const expected=passageWordRanges[activeIndex]?.text||'';
  const lastState=states[states.length-1];
  const previousExpectedEnd=lastState?(lastState.expectedIndexEnd??lastState.expectedIndex):-1;
  const followsSplitWord=!!lastState&&lastState.errorType==='spacing-split'&&previousExpectedEnd===activeIndex-1;
  if(followsSplitWord)typedTail='';
  let prefixMatches=!typedTail||normalizeLiveWord(expected).startsWith(normalizeLiveWord(typedTail));
  if(!prefixMatches&&passageWordRanges[activeIndex+1]){
   const joinedExpected=expected+passageWordRanges[activeIndex+1].text;
   prefixMatches=normalizeLiveWord(joinedExpected).startsWith(normalizeLiveWord(typedTail));
  }
  if(!prefixMatches&&lastState&&previousExpectedEnd===activeIndex-1){
   const combinedTyped=lastState.typed+' '+typedTail;
   prefixMatches=normalizeLiveWord(lastState.expected).startsWith(normalizeLiveWord(combinedTyped));
  }
  active.classList.toggle('typing-error',!prefixMatches);
 }
 const correct=states.filter(entry=>entry.status==='correct').length;
 const partial=states.filter(entry=>entry.status==='partial').length;
 const wrong=states.filter(entry=>entry.status==='wrong'||entry.status==='extra').length;
 if(elements.typedWordCount)elements.typedWordCount.textContent=liveCompletedWords.length+' words typed';
 if(elements.liveWordStatus){
  elements.liveWordStatus.textContent=correct+' correct · '+partial+' partial · '+wrong+' flagged';
  elements.liveWordStatus.dataset.errors=String(wrong+partial);
 }
 if(elements.wordProgress){
  const position=activeIndex>=0?activeIndex+1:passageWordElements.length;
  elements.wordProgress.textContent='Word '+Math.max(1,position)+' of '+Math.max(1,passageWordElements.length);
 }
}
function renderPassage(){
 syncLiveWordAligner();
 const paragraphMode=['normal','paragraph','tabbed','custom'].includes(passage?.format);
 const paragraphFormat=['paragraph','tabbed','custom'].includes(passage?.format);
 elements.passageContainer.classList.toggle('passage-paragraph-mode',paragraphMode);
 elements.passageContainer.classList.toggle('passage-paragraph-format',paragraphFormat);
 if(renderedPassageContent!==passageContent){
  const fragment=document.createDocumentFragment();
  const nodes=[];
  let cursor=0;
  passageWordRanges.forEach(word=>{
   if(word.sourceStart>cursor)fragment.append(document.createTextNode(passageContent.slice(cursor,word.sourceStart)));
   const span=document.createElement('span');
   span.className='passage-word';
   span.dataset.wordIndex=String(word.index);
   span.textContent=word.text;
   nodes.push(span);
   fragment.append(span);
   cursor=word.sourceEnd;
  });
  if(cursor<passageContent.length)fragment.append(document.createTextNode(passageContent.slice(cursor)));
  elements.passageContainer.replaceChildren(fragment);
  passageWordElements=nodes;
  renderedPassageContent=passageContent;
  applyPassageFormatter();
  displayedAlignmentRevision=-1;
 }
 
}

function renderTyped(){
 const input=elements.typingInput;
 const hadFocus=document.activeElement===input;
 const selectionStart=input.selectionStart??state.typedText.length;
 const selectionEnd=input.selectionEnd??selectionStart;
 if(input.value!==state.typedText)input.value=state.typedText;
 if(hadFocus){
  const start=testConfig?.arrowKeysAllowed
   ?Math.min(selectionStart,state.typedText.length)
   :state.typedText.length;
  const end=testConfig?.arrowKeysAllowed
   ?Math.min(selectionEnd,state.typedText.length)
   :start;
  if(input.selectionStart!==start||input.selectionEnd!==end)input.setSelectionRange(start,end);
  if(((!testConfig?.aiimsCre&&!testConfig?.ahcTyping&&!testConfig?.nativeExam)||(testConfig.aiimsCre&&testConfig.aiimsCreConfig?.autoScrollEnabled)||(testConfig.ahcTyping&&testConfig.ahcTypingConfig?.autoScrollEnabled)||(testConfig.nativeExam&&testConfig.nativeExamConfig?.autoScrollEnabled))&&(!testConfig?.arrowKeysAllowed||end===state.typedText.length)){
   if(typedScrollRaf)cancelAnimationFrame(typedScrollRaf);typedScrollRaf=requestAnimationFrame(()=>{typedScrollRaf=null;input.scrollTop=input.scrollHeight;elements.typedDisplay.scrollTop=input.scrollTop;});
   
  }
 }
}
function getScoringTranscript(){
 return state.completedPasses.length?[...state.completedPasses,state.typedText].join(' '):state.typedText;
}
function getScoringReference(){
 return state.completedPasses.length?Array(state.completedPasses.length+1).fill(passageContent).join(' '):passageContent;
}
function calculateResults(){
 const scoringReference=getScoringReference();
 const scoringTranscript=getScoringTranscript();
 if(testConfig.delhiPoliceAwotpo){
  const analysis=analyzeTyping(scoringReference,scoringTranscript);
  return evaluateDelhiPoliceAwotpoTyping({analysis,typedText:scoringTranscript,durationSeconds:testConfig.duration,profile:testConfig.delhiPoliceAwotpoConfig});
 }
 if(testConfig.delhiPoliceHcm){
  const analysis=analyzeTyping(scoringReference,scoringTranscript);
  return evaluateDelhiPoliceHcmTyping({analysis,typedText:scoringTranscript,durationSeconds:testConfig.duration,profile:testConfig.delhiPoliceHcmConfig});
 }
 if(testConfig.ahcTyping){
  const analysis=analyzeTyping(scoringReference,scoringTranscript);
  return evaluateAhcTyping({analysis,durationSeconds:Math.max(1,state.elapsedTime),profile:testConfig.ahcTypingConfig});
 }
 if(testConfig.aiimsCre){
  const analysis=analyzeTyping(scoringReference,scoringTranscript);
  const scored=evaluateAiimsCreTyping({
   typedKeystrokes:countKeystrokes(scoringTranscript),
   analysis,
   durationSeconds:testConfig.duration,
   penaltyStrokesPerMistake:testConfig.aiimsCreConfig?.penaltyStrokesPerMistake??50
  });
  return applyAiimsCreQualification(scored,{code:testConfig.examCode,aiims_cre_config:testConfig.aiimsCreConfig});
 }
 if(testConfig.upPolice){
  const analysis=analyzeTyping(scoringReference,scoringTranscript);
  return evaluateUpPoliceTyping({analysis,durationSeconds:Math.max(1,state.elapsedTime),profile:testConfig.upPoliceConfig});
 }
 if(testConfig.nativeExam){
  const analysis=analyzeTyping(scoringReference,scoringTranscript);
  return evaluateNativeExamTyping({analysis,typedText:scoringTranscript,durationSeconds:mode==='exam'?testConfig.duration:Math.max(1,state.elapsedTime),profile:testConfig.nativeExamConfig,candidateCategory:testConfig.candidateCategory,fullPassageCompleted:state.completedPasses.length>0||analysis.wordStats.unattemptedWords===0});
 }
 return evaluateTyping({
  expectedText:scoringReference,
  typedText:scoringTranscript,
  elapsedSeconds:state.elapsedTime,
  evaluationMode:testConfig.evaluationMode,
  errorPenalty:testConfig.errorPenalty,
  maxErrors:testConfig.maxErrors,
  requiredNetWPM:testConfig.requiredNetWPM,
  minAccuracy:testConfig.minAccuracy
 });
}
function updateStats(resultOverride){
 const typedLength=units(state.typedText).length;
 if(retypePassageButton&&testConfig?.retypeAllowed){
  if(state.typedText!==lastRetypeCheckText){
   lastRetypeCheckText=state.typedText;
   const typedWords=state.typedText.match(/\S+/gu)||[];
   const finalRange=passageWordRanges[passageWordRanges.length-1];
   const expectedLastWord=finalRange?finalRange.text:'';
   const lastTypedWord=typedWords[typedWords.length-1]||'';
   const reachedFinalWord=passageWordRanges.length>0&&typedWords.length>=passageWordRanges.length&&(
    state.typedText.length>=passageContent.length||/\s$/u.test(state.typedText)||lastTypedWord===expectedLastWord
   );
   if(reachedFinalWord){
    const check=analyzeTyping(passageContent,state.typedText);
    retypeReady=isCompleteRetypePass(check);
   }else retypeReady=false;
  }
  retypePassageButton.hidden=!(state.status==='running'&&retypeReady&&state.elapsedTime<testConfig.duration);
 }
 const progress=Math.min(100,(typedLength/Math.max(1,cachedPassageUnitLength||units(passageContent).length))*100);
 elements.progressFill.style.width=progress+'%';
 elements.progressText.textContent=Math.round(progress)+'% complete';
 updatePassageWordStates();
 // Keep performance metrics out of the active test. Reveal the same metrics
 // only after the attempt is finished and the final result has been calculated.
 if(state.status!=='finished')return;
 if(elements.testStats)elements.testStats.hidden=false;
 const result=resultOverride||calculateResults();
 const insufficientAttempt=result.attemptStatus==='insufficient-attempt';
 elements.grossWpm.textContent=String(result.grossWPM);
 elements.netWpm.textContent=insufficientAttempt?'Not evaluated':String(result.netWPM);
 elements.accuracy.textContent=insufficientAttempt?'Not evaluated':result.accuracy+'%';
 elements.errors.textContent=insufficientAttempt?'Not checked':String(result.errorCount);
 elements.accuracy.className='stat-value'+(insufficientAttempt?'':result.accuracy<testConfig.minAccuracy?' danger':result.accuracy<Math.min(100,testConfig.minAccuracy+5)?' warning':' success');
}
async function startTimer(){
 if(state.timerInterval||state.status!=='running')return;
 if(!state.sessionId)throw new Error('No active server session is linked to this test.');
 if(!state.serverStartPromise){
  state.serverStartPromise=api('/api/practice/sessions/'+state.sessionId+'/start',{method:'POST'});
 }
 let startedSession;
 try{
  startedSession=await state.serverStartPromise;
 }catch(error){
  state.serverStartPromise=null;
  state.status='paused';
  elements.pauseOverlay.hidden=false;
  elements.pauseOverlay.setAttribute('aria-hidden','false');
  $('pause-timer').textContent='Time remaining: '+formatTime(Math.max(0,testConfig.duration-state.elapsedTime));
  document.body.style.overflow='hidden';
  toast(error?.message||'Could not start the server timer. Your attempt is paused. Resume to retry the server start.');
  return false;
 }
 if(state.status!=='running'||state.timerInterval)return;
 const serverStartValue=String(startedSession?.session?.typing_started_at||'').trim();
 const serverNowValue=String(startedSession?.session?.server_now||'').trim();
 const normalizedServerStart=serverStartValue.includes('T')?serverStartValue:serverStartValue.replace(' ','T')+'Z';
 const normalizedServerNow=serverNowValue.includes('T')?serverNowValue:serverNowValue.replace(' ','T')+'Z';
 const serverStartMs=serverStartValue?Date.parse(normalizedServerStart):NaN;
 const serverNowMs=serverNowValue?Date.parse(normalizedServerNow):NaN;
 if(!Number.isFinite(serverStartMs)||!Number.isFinite(serverNowMs)){
  state.serverStartPromise=null;
  state.status='paused';
  elements.pauseOverlay.hidden=false;
  elements.pauseOverlay.setAttribute('aria-hidden','false');
  $('pause-timer').textContent='Time remaining: '+formatTime(Math.max(0,testConfig.duration-state.elapsedTime));
  document.body.style.overflow='hidden';
  toast('The server did not return a valid typing start timestamp. The timer is paused; resume to retry securely.');
  return false;
 }
 state.serverClockOffset=serverNowMs-Date.now();
 state.startTime=serverStartMs;
 state.timerInterval=setInterval(()=>{
  state.elapsedTime=Math.floor((Date.now()+state.serverClockOffset-state.startTime)/1000);
  const remaining=Math.max(0,testConfig.duration-state.elapsedTime);
  elements.timerValue.textContent=formatTime(remaining);
  elements.timerValue.className='timer-value'+(remaining<=60?' danger':remaining<=180?' warning':'');
  if(remaining<=0){finishTest();return;}
  // Progress and passage alignment are input-driven; the countdown only
  // needs second-level refreshes, not repeated full passage updates.
 },1000);
}
function pauseTimer(){if(state.timerInterval){clearInterval(state.timerInterval);state.timerInterval=null;}}
function runRrbPreTestSequence(profile){
 const warmupSeconds=Math.max(0,Number(profile?.warmupSeconds)||0);
 const breakSeconds=Math.max(0,Number(profile?.breakSeconds)||0);
 if(!warmupSeconds&&!breakSeconds)return Promise.resolve(true);
 return new Promise(resolve=>{
  const overlay=document.createElement('div');
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','Railway CBTST warm-up and break');
  overlay.style.cssText='position:fixed;inset:0;z-index:100000;background:rgba(12,18,32,.94);display:flex;align-items:center;justify-content:center;padding:20px;';
  const card=document.createElement('section');
  card.style.cssText='width:min(760px,100%);max-height:92vh;overflow:auto;background:#fff;color:#172033;border-radius:16px;padding:24px;box-shadow:0 20px 70px rgba(0,0,0,.35);';
  const heading=document.createElement('h2');
  heading.textContent='Railway CBTST preparation';
  heading.style.cssText='margin:0 0 8px;font-size:22px;';
  const stage=document.createElement('p');
  stage.style.cssText='margin:0 0 8px;font-weight:700;font-size:18px;';
  const timer=document.createElement('p');
  timer.setAttribute('aria-live','polite');
  timer.style.cssText='font-size:32px;font-weight:800;font-variant-numeric:tabular-nums;margin:8px 0 16px;';
  const instruction=document.createElement('p');
  instruction.style.cssText='margin:0 0 12px;color:#475569;';
  const practice=document.createElement('textarea');
  practice.setAttribute('aria-label','Unscored warm-up typing area');
  practice.placeholder='Use this unscored minute to get familiar with the keyboard.';
  practice.style.cssText='display:block;width:100%;min-height:130px;padding:12px;border:1px solid #94a3b8;border-radius:8px;font:16px/1.5 inherit;resize:vertical;';
  const sample=document.createElement('div');
  sample.textContent=passageContent;
  sample.style.cssText='margin-top:12px;padding:12px;background:#f1f5f9;border-radius:8px;max-height:180px;overflow:auto;white-space:pre-wrap;line-height:1.5;';
  const cancel=document.createElement('button');
  cancel.type='button';cancel.textContent='Cancel and return';
  cancel.style.cssText='margin-top:16px;padding:10px 16px;border:1px solid #64748b;border-radius:8px;background:#fff;color:#172033;font-weight:600;cursor:pointer;';
  card.append(heading,stage,timer,instruction,practice,sample,cancel);
  overlay.append(card);document.body.append(overlay);
  let interval=null,stageIndex=0,remaining=0,settled=false;
  const stages=[
   {name:'1-minute typing practice',seconds:warmupSeconds,canType:true,note:'This practice is not scored. The displayed passage is reset before the evaluated test.'},
   {name:'Break',seconds:breakSeconds,canType:false,note:'Please wait. The evaluated 10-minute test starts after this break.'}
  ].filter(item=>item.seconds>0);
  const finish=(accepted)=>{
   if(settled)return;settled=true;if(interval)clearInterval(interval);
   overlay.remove();resolve(accepted);
  };
  const showStage=()=>{
   if(stageIndex>=stages.length){finish(true);return;}
   const current=stages[stageIndex];remaining=current.seconds;
   stage.textContent=current.name;
   instruction.textContent=current.note;
   practice.hidden=!current.canType;practice.disabled=!current.canType;
   sample.hidden=!current.canType;
   practice.value='';
   timer.textContent=formatTime(remaining);
  };
  cancel.addEventListener('click',()=>finish(false));
  showStage();
  interval=setInterval(()=>{
   remaining=Math.max(0,remaining-1);timer.textContent=formatTime(remaining);
   if(remaining===0){stageIndex+=1;showStage();}
  },1000);
  if(warmupSeconds>0)practice.focus();
 });
}
async function startTest({automatic=false}={}){
 if(state.status!=='ready')return;
 elements.confirmStart.disabled=true;
 try{
  if(testConfig.warmupSeconds+testConfig.breakSeconds>0){
   const completed=await runRrbPreTestSequence(testConfig.nativeExamConfig);
   if(!completed){location.assign('/passages?profileId='+encodeURIComponent(testConfig.profileId));return;}
  }
  const response=await api('/api/practice/sessions',{method:'POST',body:JSON.stringify({passageId:testConfig.passageId,passageNumber:testConfig.passageNumber,examProfileId:testConfig.profileId,attemptMode:mode})});
  state.sessionId=response.session.id;
  state.sessionSaved=false;state.resultSaved=false;state.status='running';
  hideStartModal();elements.typingInput.readOnly=false;elements.typingInput.placeholder='';
  elements.inputWrapper.classList.add('active');elements.header.classList.add('running');
  if(elements.submitTest){elements.submitTest.hidden=false;elements.submitTest.textContent='Submit Test';}
  elements.typingInput.focus({preventScroll:true});renderTyped();
  toast('Timed exam is ready. Click the typing box and begin; the timer starts with your first character.');
 }catch(error){if(automatic)showStartModal();toast(error?.message||'Could not start the typing session.');}
 finally{elements.confirmStart.disabled=false;}
}
function pauseTest(){
 if(state.status!=='running'||!state.startTime)return;
 state.status='paused';pauseTimer();
 elements.pauseOverlay.hidden=false;elements.pauseOverlay.setAttribute('aria-hidden','false');
 $('pause-timer').textContent='Time remaining: '+formatTime(Math.max(0,testConfig.duration-state.elapsedTime));
 document.body.style.overflow='hidden';
}
function resumeTest(){
 if(state.status!=='paused')return;state.status='running';elements.pauseOverlay.hidden=true;elements.pauseOverlay.setAttribute('aria-hidden','true');document.body.style.overflow='';
 // Retry the server start when the first keystroke could not establish it.
 // startTimer is also safe for a previously-started session that was paused.
 startTimer();elements.typingInput.focus();
}
async function saveResult(result){
 if(state.resultSaved&&state.savedResultId)return state.savedResultId;
 if(!state.sessionId)throw new Error('No practice session is linked to this test.');
 if(!state.sessionSaved){
  const sessionPayload={typedText:getScoringTranscript(),inputMetrics:{textInputEvents:state.inputMetrics.textInputEvents,backspacePresses:state.inputMetrics.backspacePresses,deletePresses:state.inputMetrics.deletePresses,enterPresses:state.inputMetrics.enterPresses,tabPresses:state.inputMetrics.tabPresses,retypePasses:state.inputMetrics.retypePasses,completedPassLengths:state.completedPasses.map(pass=>pass.length),displayMode},status:'completed'};
  const completed=await api('/api/practice/sessions/'+state.sessionId,{method:'PATCH',body:JSON.stringify(sessionPayload)});
  state.authoritativeScore=completed?.score||null;
  state.sessionSaved=true;
 }
 const saved=await api('/api/results',{method:'POST',body:JSON.stringify({
  examinationProfileId:testConfig.profileId,examinationCode:testConfig.examCode,
  passageId:testConfig.passageId,passageNumber:testConfig.passageNumber,
  sessionId:state.sessionId
 })});
 state.savedResultId=Number(saved?.result?.id)||null;
 const reportLink=$('view-result-report');
 if(reportLink&&state.savedResultId)reportLink.href='/results/'+encodeURIComponent(state.savedResultId);
 state.resultSaved=true;
 return state.savedResultId;
}
function renderFinishedResult(result,analysis,scoringReference,scoringTranscript){
 state.finishedResults=result;
 renderTypingAnalysis($('result-analysis'),analysis,scoringReference,scoringTranscript,{
  ...state.inputMetrics,
  displayMode,attemptMode:mode,
  typedKeystrokes:countKeystrokes(scoringTranscript),
  typedWords:analysis.wordStats.typedWords,
  correctWords:result.correctWords??analysis.wordStats.exactWords,
  incorrectWords:analysis.summary.wordErrorCount,
  grossWPM:result.grossWPM,netWPM:result.netWPM,
  accuracy:result.accuracy,errors:result.errorCount,fullMistakes:result.errorCheckingPerformed===false?null:result.fullMistakes??analysis.summary.fullMistakes,halfMistakes:result.errorCheckingPerformed===false?null:result.halfMistakes??analysis.summary.halfMistakes,
  attemptStatus:result.attemptStatus??null,qualification:result.attemptStatus==='insufficient-attempt'?'Insufficient Attempt':result.practiceOnly?'Practice Only':result.qualified?'Qualified':'Not Qualified',practiceOnly:result.practiceOnly===true,errorCheckingPerformed:result.errorCheckingPerformed!==false,
  marksObtained:result.marksObtained??null,maximumMarks:result.maximumMarks??null,minimumMarks:result.minimumMarks??null,categoryUsed:result.categoryUsed??null,categoryRequired:result.categoryRequired===true,categoryStatus:result.categoryStatus??null,maximumErrorPercentage:result.maximumErrorPercentage??null,wrongWords:result.wrongWords??null,omittedWords:result.omittedWords??null,extraWords:result.extraWords??null,ignoredExtraWords:result.ignoredExtraWords??null,scoredExtraWords:result.scoredExtraWords??null,
  deductionPerError:result.deductionPerError??null,totalDeduction:result.totalDeduction??null,scoringStrategy:result.scoringStrategy??null,
  speedGateMet:result.speedGateMet??null,marksGateMet:result.marksGateMet??null,
  minimumKeystrokes:result.minimumKeystrokes??null,minimumWPM:result.minimumWPM??null,keystrokeGateMet:result.keystrokeGateMet??null,
  minimumNetKeystrokesPerHour:result.minimumNetKeystrokesPerHour??null,grossKeystrokesPerHour:result.grossKeystrokesPerHour??null,netKeystrokesPerHour:result.netKeystrokesPerHour??null,
  minimumKeystrokesPerHour:result.minimumKeystrokesPerHour??null,correctKeystrokesPerHour:result.correctKeystrokesPerHour??null,penaltyStrokes:result.penaltyStrokes??null,
  minimumAccuracy:result.minimumAccuracy??null,accuracyGateMet:result.accuracyGateMet??null,wpmGateMet:result.wpmGateMet??null,kdpHGateMet:result.kdpHGateMet??null,
  minimumAttemptedWords:result.minimumAttemptedWords??null,minimumWordsMet:result.minimumWordsMet??null,fullPassageCompleted:result.fullPassageCompleted??null,durationStatus:result.durationStatus??null,targetWordsStatus:result.targetWordsStatus??null,scoringStatus:result.scoringStatus??null,qualificationStatus:result.qualificationStatus??null,qualified:result.qualified??null,typingComponentQualified:result.typingComponentQualified??null,interTestIntervalMinutes:result.interTestIntervalMinutes??null,interTestIntervalStatus:result.interTestIntervalStatus??null,
  errorPercentage:result.errorPercentage??null,errorLimit:result.errorLimit??result.maximumErrorPercentage??null,errorGateMet:result.errorGateMet??null,
  fullMistakes:result.fullMistakes??null,halfMistakes:result.halfMistakes??null,totalMistakes:result.totalMistakes??null,
  evaluationMode:result.evaluationMode??null,scoringStrategy:result.scoringStrategy??null,
  errorAllowancePercentage:result.errorAllowancePercentage??null,ignoredErrors:result.ignoredErrors??null,excessErrors:result.excessErrors??null,penaltyWords:result.penaltyWords??null,rawErrors:result.rawErrors??null,
  durationSeconds:result.elapsed,qualified:result.qualified,attemptStatus:result.attemptStatus??null,errorCheckingPerformed:result.errorCheckingPerformed!==false,qualificationStatus:result.qualificationStatus??null,qualification:result.attemptStatus==='insufficient-attempt'?'Insufficient Attempt':result.practiceOnly?'Practice Only':result.qualified?'Qualified':'Not Qualified',practiceOnly:result.practiceOnly===true,
  minimumNetWPM:result.minimumNetWPM??null,
  language:passage?.language||testConfig.language||'—'
 });
 updateStats(result);
 showEndModal(result);
}
async function finishTest(){
 if(state.status==='finished'||state.status==='loading')return;
 if(state.serverStartPromise){try{await state.serverStartPromise;}catch{return;}}
 if(!state.startTime){toast('Start typing before submitting this session.');return;}
 else if(state.status!=='paused')state.elapsedTime=Math.max(1,Math.floor((Date.now()+state.serverClockOffset-state.startTime)/1000));
 state.elapsedTime=Math.min(testConfig.duration,state.elapsedTime);
 if(testConfig.allowEarlySubmission!==true&&state.elapsedTime<testConfig.duration){
  toast('This examination requires the full '+formatTime(testConfig.duration)+' duration. The timer will submit your attempt automatically when time expires.');
  return;
 }
 state.status='finished';state.endTime=Date.now();pauseTimer();
 if(elements.submitTest)elements.submitTest.hidden=true;
 const result=calculateResults();
 const scoringReference=getScoringReference();
 const scoringTranscript=getScoringTranscript();
 const analysis=analyzeTyping(scoringReference,scoringTranscript);
 state.finishedAnalysis=analysis;
 renderFinishedResult(result,analysis,scoringReference,scoringTranscript);
 elements.typingInput.readOnly=true;elements.inputWrapper.classList.remove('active');
 const status=$('result-save-status');status.textContent='Saving your result…';status.dataset.kind='info';
 try{
  await saveResult(result);
  if(state.authoritativeScore)renderFinishedResult(state.authoritativeScore,analysis,scoringReference,scoringTranscript);
  status.textContent='Result saved to your account.';status.dataset.kind='success';
 }catch(error){
  status.textContent='Result could not be saved: '+(error?.message||'Please try again.')+' You can retry below.';
  status.dataset.kind='error';$('retry-result-save').hidden=false;
 }
}
function showEndModal(result){
 elements.endModalOverlay.hidden=false;elements.endModalOverlay.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
 const insufficientAttempt=result.attemptStatus==='insufficient-attempt';
 $('final-gross-wpm').textContent=result.grossWPM;$('final-net-wpm').textContent=insufficientAttempt?'Not evaluated':result.netWPM;$('final-accuracy').textContent=insufficientAttempt?'Not evaluated':result.accuracy+'%';$('final-errors').textContent=insufficientAttempt?'Not checked':result.errorCount;
 const badge=$('qualification-badge');badge.textContent=insufficientAttempt?'Insufficient Attempt':result.practiceOnly?'Practice Only':result.qualified?'Qualified':'Not Qualified';badge.className=insufficientAttempt||result.practiceOnly?'qualification-badge':'qualification-badge '+(result.qualified?'success':'danger');
 const list=$('requirements-list');list.replaceChildren();
 Object.entries(result.requirements).forEach(([key,item])=>{
  const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key==='netWPM'?'Minimum Net WPM':key==='marks'?'Minimum Marks':key==='accuracy'?'Minimum Accuracy':key==='keystrokes'?'Minimum Keystrokes':key==='errorChecking'?'Error checking':key==='passageWords'?'Passage Words':key==='durationSeconds'?'Test Duration':'Maximum Errors';
  dd.textContent=key==='errorChecking'?'Not performed — insufficient gross input':String(item.achieved)+' / '+String(item.required)+' '+(item.met?'✓ Met':'✗ Not met');list.append(dt,dd);
 });
 if(result.categoryRequired || result.categoryUsed){
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent='SSC candidate category';
  dd.textContent=result.categoryUsed ? result.categoryUsed+(result.maximumErrorPercentage==null?'':' · '+result.maximumErrorPercentage+'% error limit') : 'Not set — category-based error gate not evaluated';
  list.append(dt,dd);
 }
 if(testConfig?.ahcTyping || testConfig?.delhiPoliceHcm){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent='Marks Obtained';dd.textContent=String(result.marksObtained)+' / '+String(result.maximumMarks);list.append(dt,dd);}
}
async function retrySave(){
 if(!state.finishedResults)return;const button=$('retry-result-save');button.disabled=true;
 try{await saveResult(state.finishedResults);if(state.authoritativeScore)renderFinishedResult(state.authoritativeScore,state.finishedAnalysis,getScoringReference(),getScoringTranscript());$('result-save-status').textContent='Result saved to your account.';$('result-save-status').dataset.kind='success';button.hidden=true;}
 catch(error){$('result-save-status').textContent='Save failed: '+(error?.message||'Please try again.');}
 finally{button.disabled=false;}
}
function hideEndModal(){elements.endModalOverlay.hidden=true;elements.endModalOverlay.setAttribute('aria-hidden','true');document.body.style.overflow='';}
function resetTest(){
 pauseTimer();state.status='ready';state.startTime=null;state.endTime=null;state.elapsedTime=0;state.serverStartPromise=null;state.typedText='';state.completedPasses=[];state.inputMetrics.retypePasses=0;lastRetypeCheckText=null;retypeReady=false;if(retypePassageButton)retypePassageButton.hidden=true;state.sessionId=null;state.sessionSaved=false;state.resultSaved=false;state.savedResultId=null;state.authoritativeScore=null;state.finishedResults=null;state.finishedAnalysis=null;state.inputMetrics={textInputEvents:0,backspacePresses:0,deletePresses:0,enterPresses:0,tabPresses:0,retypePasses:0};
 elements.timerValue.textContent=formatTime(testConfig.duration);elements.timerValue.className='timer-value';elements.grossWpm.textContent='—';elements.netWpm.textContent='—';elements.accuracy.textContent='—';elements.errors.textContent='—';
 elements.progressFill.style.width='0%';elements.progressText.textContent='0% complete';elements.typingInput.readOnly=true;elements.inputWrapper.classList.remove('active');elements.header.classList.remove('running');if(elements.submitTest)elements.submitTest.hidden=true;resetLiveWordAligner();
 $('result-save-status').textContent='';$('retry-result-save').hidden=true;const reportLink=$('view-result-report');if(reportLink)reportLink.href='/results';renderPassage();renderTyped();updateStats();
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
 if(testConfig.ctrlAllowed===false&&(event.key==='Control'||event.key==='Meta')){event.preventDefault();return;}
 if(event.ctrlKey||event.metaKey){
  if(testConfig.ctrlAllowed===false){event.preventDefault();return;}
  const shortcut=event.key.toLowerCase();
  if((shortcut==='x'&&!testConfig.deleteAllowed)||(['z','y'].includes(shortcut)&&(!testConfig.backspaceAllowed||!testConfig.deleteAllowed))){event.preventDefault();toast('This editing shortcut is disabled for this test.');return;}
  if(testConfig.pasteDisabled&&['c','v','x','a'].includes(shortcut)){event.preventDefault();toast('Copy, paste and cut are disabled for this test.');}
  return;
 }
 if(event.key==='Escape'&&testConfig.escapeAllowed===false){event.preventDefault();return;}
 if(event.key===' '&&testConfig.blockDoubleSpaces&&state.typedText.endsWith(' ')){event.preventDefault();return;}
 if(event.key==='Backspace'){
  if(!testConfig.backspaceAllowed){event.preventDefault();return;}
  state.inputMetrics.backspacePresses+=1;
  if(testConfig.arrowKeysAllowed)return;
  event.preventDefault();
  if(state.typedText.length){
   if(testConfig.backspaceRule==='word'){
    let cursor=state.typedText.length;
    if(cursor>0&&/\s/u.test(state.typedText[cursor-1]))cursor-=1;
    const prefix=state.typedText.slice(0,cursor);
    const lastSpace=Math.max(prefix.lastIndexOf(' '),prefix.lastIndexOf('\n'),prefix.lastIndexOf('\t'));
    state.typedText=state.typedText.slice(0,lastSpace+1);
   }else state.typedText=units(state.typedText).slice(0,-1).join('');
   renderPassage();renderTyped();updateStats();
  }
  return;
 }
 if(event.key==='Delete'){
  if(!testConfig.deleteAllowed||!testConfig.arrowKeysAllowed)event.preventDefault();
  else state.inputMetrics.deletePresses+=1;
  return;
 }
 if(event.key.startsWith('Arrow')){if(!testConfig.arrowKeysAllowed)event.preventDefault();return;}
 if(event.key==='Tab'){event.preventDefault();if(testConfig.tabAllowed===false)return;if(!state.startTime)startTimer();state.inputMetrics.tabPresses+=1;state.inputMetrics.textInputEvents+=1;state.typedText+='\t';renderPassage();renderTyped();updateStats();return;}
 if(event.key==='Enter'){
  event.preventDefault();
  if(testConfig.enterAllowed===false)return;
  if(testConfig.paragraphSeparatorKey==='Tab'){toast('Use Tab to separate paragraphs in this examination profile.');return;}
  if(!state.startTime)startTimer();state.inputMetrics.enterPresses+=1;state.inputMetrics.textInputEvents+=1;state.typedText+='\n';renderPassage();renderTyped();updateStats();return;
 }
 if(event.key.length===1&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
  if(testConfig.arrowKeysAllowed)return;
  event.preventDefault();if(!state.startTime)startTimer();state.inputMetrics.textInputEvents+=1;state.typedText+=event.key;renderPassage();renderTyped();updateStats();
 }
}
function handleCompositionStart(){state.isComposing=true;}
function handleCompositionEnd(event){
 state.isComposing=false;
 if(testConfig?.arrowKeysAllowed){
  if(!state.startTime)startTimer();
  state.typedText=elements.typingInput.value;
  renderPassage();renderTyped();updateStats();
  return;
 }
 if(event.data){
  if(!state.startTime)startTimer();
  state.inputMetrics.textInputEvents+=1;
  state.typedText+=event.data;
  renderPassage();renderTyped();updateStats();
 }
}
function handleInput(event){
 if(state.status!=='running'||state.isComposing)return;
 const value=event.target.value;
 if(testConfig.arrowKeysAllowed){
  if(value!==state.typedText){
   if(!state.startTime)startTimer();
   recordTextInput(state.typedText,value);
   state.typedText=value;
   renderPassage();renderTyped();updateStats();
  }
  return;
 }
 if(value.startsWith(state.typedText)&&value.length>state.typedText.length){
  if(!state.startTime)startTimer();
  recordTextInput(state.typedText,value);
  state.typedText=value;
  renderPassage();renderTyped();updateStats();
 }else if(value!==state.typedText){
  event.target.value=state.typedText;
 }
}
async function loadTest(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));return;}
 try{
  // The full-screen test page does not load student-shell.js, so enforce
  // the same server-verified role boundary before fetching student data.
  const profileData=await api('/api/user/profile');
  const role=String(profileData.user?.role||'').toUpperCase();
  const privilegedRoles=new Set(['ADMIN','SUPER_ADMIN','EXAM_MANAGER','PASSAGE_MANAGER','RESULT_MANAGER','STUDENT_SUPPORT','INSTITUTE_MANAGER']);
  if(privilegedRoles.has(role)){location.replace('/admin');return;}
  if(!Number.isSafeInteger(profileId)||profileId<=0||!Number.isSafeInteger(passageId)||passageId<=0){showSplash('Passage not selected','Open a passage from your examination profile to start a test.');return;}
  const data=await api('/api/practice/passages/'+passageId+'?profileId='+profileId);
  passage=data.passage;passageContent=passage.content;cachedPassageUnitLength=units(passageContent).length;
  resetLiveWordAligner();
  try {
   const stored=typeof passage.formatter_config==='string'?JSON.parse(passage.formatter_config||'{}'):(passage.formatter_config||{});
   passageFormatter={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,containerWidth:1180,...stored};
  } catch { passageFormatter={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,fontFamily:'auto',containerWidth:1180}; }
  applyPassageFormatter();
  const aiimsCreProfile=getAiimsCreProfile(passage);
  const ahcTypingProfile=getAhcTypingProfile(passage);
  const upPoliceProfile=getUpPoliceTypingProfile(passage);
  const delhiPoliceHcmProfile=getDelhiPoliceHcmProfile(passage);
  const delhiPoliceAwotpoProfile=getDelhiPoliceAwotpoProfile(passage);
  const nativeExamProfile=getNativeExamProfile(passage);
  const profileFontConfig=getDelhiPoliceHcmProfile(passage)||nativeExamProfile;
  if(profileFontConfig?.fontFamilyOptions?.length){const allowedFonts=profileFontConfig.fontFamilyOptions; if(!allowedFonts.includes(passageFormatter.fontFamily)){passageFormatter.fontFamily=profileFontConfig.defaultFontFamily||allowedFonts[0];} applyPassageFormatter();}
  const practiceInputExam={...passage,ahc_typing_config:ahcTypingProfile?{input_mode:ahcTypingProfile.inputMode}:undefined,aiims_cre_config:aiimsCreProfile?{input_mode:aiimsCreProfile.inputMode}:undefined,delhi_police_hcm_config:delhiPoliceHcmProfile||undefined};
  practiceDisplayExam=practiceInputExam;
  inputPolicy=getPracticeInputPolicy(practiceInputExam);
  const timedSessionPolicy=resolveTimedSessionPolicy({exam:practiceInputExam,attemptMode:mode});
  displayMode=resolvePracticeDisplayMode(practiceInputExam,params.get('displayMode')||inputPolicy.examMode);
  const configuredDurationSeconds=(mode==='mock'&&nativeExamProfile?.mockDurationSeconds)?nativeExamProfile.mockDurationSeconds:nativeExamProfile?.durationSeconds??delhiPoliceAwotpoProfile?.durationSeconds??delhiPoliceHcmProfile?.durationSeconds??upPoliceProfile?.durationSeconds??ahcTypingProfile?.durationSeconds??aiimsCreProfile?.durationSeconds??(Number(passage.duration_minutes)>0?Number(passage.duration_minutes)*60:null);
  if(!Number.isFinite(Number(configuredDurationSeconds))||Number(configuredDurationSeconds)<=0){throw new Error('A valid timed duration is not configured for this examination profile. Please contact the administrator before starting this test.');}
  testConfig={
   profileId:Number(passage.profile_id),passageId:Number(passage.id),passageNumber:Number(passage.passage_number),
   examCode:passage.exam_code,examName:passage.exam_name,passageTitle:passage.title,language:passage.language,candidateCategory:passage.candidate_category||null,keyboardLayout:delhiPoliceAwotpoProfile?'English (US) · simulator default (not prescribed by notice)':(passage.profile_keyboard||passage.exam_keyboard||''),
   aiimsCre:Boolean(aiimsCreProfile),aiimsCreConfig:aiimsCreProfile,ahcTyping:Boolean(ahcTypingProfile),ahcTypingConfig:ahcTypingProfile,upPolice:Boolean(upPoliceProfile),upPoliceConfig:upPoliceProfile,delhiPoliceHcm:Boolean(delhiPoliceHcmProfile),delhiPoliceHcmConfig:delhiPoliceHcmProfile,delhiPoliceAwotpo:Boolean(delhiPoliceAwotpoProfile),delhiPoliceAwotpoConfig:delhiPoliceAwotpoProfile,nativeExam:Boolean(nativeExamProfile),nativeExamConfig:nativeExamProfile,minimumKeystrokes:aiimsCreProfile?.minimumKeystrokes??delhiPoliceAwotpoProfile?.minimumKeystrokes??null,
   duration:Number(configuredDurationSeconds),allowEarlySubmission:timedSessionPolicy.allowEarlySubmission,
   warmupSeconds:nativeExamProfile?.warmupSeconds??0,breakSeconds:nativeExamProfile?.breakSeconds??0,
   requiredNetWPM:nativeExamProfile?.minimumNetWpm??nativeExamProfile?.minimumWpm??delhiPoliceHcmProfile?.minimumNetWpm??upPoliceProfile?.minimumWpm??ahcTypingProfile?.minimumNetWpm??(aiimsCreProfile?(aiimsCreProfile.minimumNetWpm??0):Number(passage.passing_wpm||0)),
   speedRequirementLabel:delhiPoliceAwotpoProfile?'1,000 key depressions in 15 minutes':nativeExamProfile?.minimumKeystrokesPerHour
    ? nativeExamProfile.minimumKeystrokesPerHour.toLocaleString('en-IN')+' correct KDPH'
    : nativeExamProfile?.minimumWpm
     ? nativeExamProfile.minimumWpm+' WPM'
     : upPoliceProfile?.minimumWpm
      ? upPoliceProfile.minimumWpm+' WPM'
      : nativeExamProfile?.minimumNetWpm
      ? nativeExamProfile.minimumNetWpm+' net WPM'
      : (aiimsCreProfile&&aiimsCreProfile.minimumNetKeystrokesPerHour
        ? aiimsCreProfile.minimumNetKeystrokesPerHour.toLocaleString('en-IN')+' net KDPH'
        : null),
   minAccuracy:nativeExamProfile?.minimumAccuracy??(upPoliceProfile?.accuracyThreshold??((aiimsCreProfile||ahcTypingProfile)?0:Number(passage.passing_accuracy||0))),
   retypeAllowed:nativeExamProfile?.retypeAllowed===true||delhiPoliceHcmProfile?.retypeAllowed===true||upPoliceProfile?.retypeAllowed===true,
   backspaceRule:nativeExamProfile?.backspaceRule||upPoliceProfile?.backspaceRule||'full',blockDoubleSpaces:nativeExamProfile?.blockDoubleSpaces===true,paragraphSeparatorKey:nativeExamProfile?.paragraphSeparatorKey||null,
   maxErrors:(aiimsCreProfile||ahcTypingProfile)?null:(passage.max_errors===null?null:Number(passage.max_errors)),
   backspaceAllowed:nativeExamProfile?nativeExamProfile.backspaceRule!=='disabled':(delhiPoliceHcmProfile||delhiPoliceAwotpoProfile)?true:(aiimsCreProfile||ahcTypingProfile)?(ahcTypingProfile?.backspaceAllowed??aiimsCreProfile.backspaceAllowed)!==false:upPoliceProfile?upPoliceProfile.backspaceAllowed===true:Number(passage.backspace_allowed)!==0,enterAllowed:ahcTypingProfile?.enterAllowed!==false,tabAllowed:ahcTypingProfile?.tabAllowed!==false,escapeAllowed:ahcTypingProfile?.escapeAllowed!==false,ctrlAllowed:upPoliceProfile?upPoliceProfile.ctrlAllowed===true:ahcTypingProfile?.ctrlAllowed!==false,deleteAllowed:nativeExamProfile?nativeExamProfile.deleteAllowed:(delhiPoliceHcmProfile?delhiPoliceHcmProfile.deleteAllowed:(aiimsCreProfile||ahcTypingProfile)?false:upPoliceProfile?upPoliceProfile.deleteAllowed===true:delhiPoliceAwotpoProfile?true:Number(passage.delete_allowed)===1),
   arrowKeysAllowed:nativeExamProfile?nativeExamProfile.arrowKeysAllowed===true:(delhiPoliceHcmProfile?delhiPoliceHcmProfile.arrowKeysAllowed:(aiimsCreProfile||ahcTypingProfile)?false:upPoliceProfile?upPoliceProfile.arrowKeysAllowed===true:Number(passage.arrow_keys_allowed)===1),pasteDisabled:nativeExamProfile?nativeExamProfile.pasteDisabled!==false:(aiimsCreProfile||ahcTypingProfile)?true:upPoliceProfile?upPoliceProfile.pasteDisabled!==false:Number(passage.paste_disabled)!==0,
   showErrorsLive:nativeExamProfile?nativeExamProfile.errorHighlightingEnabled===true:(aiimsCreProfile||ahcTypingProfile||upPoliceProfile||delhiPoliceHcmProfile||delhiPoliceAwotpoProfile)?false:Number(passage.show_errors_live)!==0,
   evaluationMode:(nativeExamProfile||aiimsCreProfile||ahcTypingProfile||upPoliceProfile||delhiPoliceHcmProfile||delhiPoliceAwotpoProfile)?'word':passage.evaluation_mode==='word'?'word':'character',
   errorPenalty:Number(passage.error_penalty??1)
  };
  // All student passage launches use the profile's timed-test policy.
  displayMode=resolvePracticeDisplayMode(practiceInputExam,params.get('displayMode')||inputPolicy.examMode);
  setModalConfig();applyTypingMode();applyDisplayMode(displayMode);state.status='ready';hideSplash();renderPassage();renderTyped();updateStats();
  $('result-save-status').textContent='';$('retry-result-save').hidden=true;
  hideStartModal();await startTest({automatic:true});
 }catch(error){
  if(error?.status===401||error?.status===403){
   ['tsz_authenticated','tsz_auth_token','tsz_user_name','tsz_user_email'].forEach(key=>{try{localStorage.removeItem(key);}catch{}});
   location.replace('/login?redirect='+encodeURIComponent(location.pathname+location.search));
   return;
  }
  showSplash('Unable to load this typing test',error?.message||'The passage could not be loaded for this examination profile.');
 }
}
elements.confirmStart.addEventListener('click',()=>startTest());
document.querySelectorAll('input[name="display-mode"]').forEach(input=>input.addEventListener('change',()=>applyDisplayMode(input.value)));
async function downloadReferenceSheet(button){
 if(!passage||!testConfig)return;
 const previous=button?.textContent;
 if(button){button.disabled=true;button.textContent='Preparing A4 sheet…';}
 try{await downloadPassageA4Pdf({...passage,formatter_config:passageFormatter},{exam_name:testConfig.examName,defaultFontFamily:testConfig.delhiPoliceHcmConfig?.defaultFontFamily||testConfig.nativeExamConfig?.defaultFontFamily||testConfig.aiimsCreConfig?.defaultFontFamily||(testConfig.aiimsCreConfig?.language==='Hindi'?'mangal':null)||((testConfig.ahcTypingConfig?.language==='Hindi'||testConfig.upPoliceConfig?.language==='Hindi')?'mangal':null)||passageFormatter.fontFamily});}
 catch(error){toast(error?.message||'Could not prepare the A4 reference sheet.');}
 finally{if(button){button.disabled=false;button.textContent=previous||'Download A4 reference';}}
}
if(elements.downloadPaper)elements.downloadPaper.addEventListener('click',()=>downloadReferenceSheet(elements.downloadPaper));
if(elements.downloadPaperActive)elements.downloadPaperActive.addEventListener('click',()=>downloadReferenceSheet(elements.downloadPaperActive));
function requestSubmitTest(){
 if(!['running','paused'].includes(state.status))return;
 const message='Submit this typing test now? Your current text will be evaluated.';
 if(!confirm(message))return;
 finishTest();
}
if(elements.submitTest)elements.submitTest.addEventListener('click',requestSubmitTest);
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
elements.typingInput.addEventListener('beforeinput',event=>{const type=String(event.inputType||'');const blocked=(testConfig?.pasteDisabled&&['insertFromPaste','insertFromDrop','insertFromYank'].includes(type))||(testConfig?.backspaceAllowed===false&&type==='deleteContentBackward')||(testConfig?.deleteAllowed===false&&['deleteContentForward','deleteByCut','deleteByDrag'].includes(type))||(['historyUndo','historyRedo'].includes(type)&&(testConfig?.ctrlAllowed===false||testConfig?.backspaceAllowed===false||testConfig?.deleteAllowed===false));if(blocked){event.preventDefault();toast('This editing action is disabled for this test.');}});
elements.typingInput.addEventListener('drop',event=>{if(testConfig?.pasteDisabled){event.preventDefault();toast('Dropping text is disabled for this test.');}});
elements.typingInput.addEventListener('copy',event=>{if(testConfig?.pasteDisabled)event.preventDefault();});
elements.typingInput.addEventListener('cut',event=>{if(testConfig?.pasteDisabled||!testConfig?.deleteAllowed){event.preventDefault();toast('Cut is disabled for this examination.');}});
elements.typingInput.addEventListener('contextmenu',event=>event.preventDefault());
elements.inputWrapper.addEventListener('click',()=>{if(state.status==='running')elements.typingInput.focus({preventScroll:true});});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(state.status==='running'&&state.startTime){event.preventDefault();toast('Timed tests cannot be paused. The official timer continues.');}else if(state.status==='paused')resumeTest();}});
window.addEventListener('beforeunload',event=>{if(state.status==='running'||state.status==='paused'){event.preventDefault();event.returnValue='';}});
window.addEventListener('tsz:return-home',async()=>{
 if(state.status==='running'||state.status==='paused'){
  if(!confirm('Return to the home page? Your current typing attempt will be marked as abandoned.'))return;
  pauseTimer();state.status='abandoning';
  await abandonSession();
 }
 location.assign('/');
});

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
