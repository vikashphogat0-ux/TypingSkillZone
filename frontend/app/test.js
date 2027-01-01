import {api,readStudentToken} from "./api.js";
import {escapeHtml} from "./catalogue.js";
import {resolveTimedSessionPolicy} from "../../src/timed-session-policy.js";
import {resolvePracticeDisplayMode} from "../../src/practice-profile-policy.js";
import {analyzeTyping} from "../../src/typing-evaluator.js";
import {normalizeDiagnosticRows} from "../../src/components/typing-analysis-view.js?v=tsz-results-20261231-authoritative-errors-r16";
import {isCompleteRetypePass} from "../../src/retype-policy.js";
import {getNativeExamProfile} from "../../src/native-exam-profiles.js";
import {getDelhiPoliceHcmProfile} from "../../src/delhi-police-hcm-config.js"; import {getDelhiPoliceAwotpoProfile} from "../../src/delhi-police-awotpo-config.js";
import {getAiimsCreProfile} from "../../src/aiims-cre-config.js";
import {getAhcTypingProfile} from "../../src/ahc-typing-config.js";
import {getUpPoliceTypingProfile} from "../../src/up-police-typing-config.js";
import {downloadPassageA4Pdf} from "../../src/components/passage-pdf.js?v=tsz-pdf-20261231-r9";
const esc=escapeHtml,currentPath=typeof location!=="undefined"?location.pathname:"/rebuild",ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
const formatTime=seconds=>{const n=Math.max(0,Math.floor(Number(seconds)||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
const parseObject=value=>{if(value&&typeof value==="object")return value;try{return JSON.parse(value||"{}");}catch{return{};}};
const flag=(value,fallback=false)=>value===null||value===undefined?fallback:(value===true||value===1||value==="1");
export function countCompletedWords(inputText){return (String(inputText??'').match(/\S+(?=\s)/gu)||[]).length;}
export function hasReachedRetypeBoundary(inputText,referenceWordCount,expectedLastWord){
 const text=String(inputText??"");
 const words=text.match(/\S+/gu)||[];
 return words.length>=Number(referenceWordCount)&&(/\s$/u.test(text)||words.at(-1)===String(expectedLastWord??""));
}
export function isBlockedPasteInputType(inputType){
 return ["insertFromPaste","insertFromDrop","insertFromYank"].includes(String(inputType||""));
}
export function isBlockedEditingInputType(inputType,policy={}){
 const type=String(inputType||"");
 if(policy.pasteDisabled===true&&isBlockedPasteInputType(type))return true;
 if(policy.backspaceAllowed===false&&type==="deleteContentBackward")return true;
 if(policy.deleteAllowed===false&&["deleteContentForward","deleteByCut","deleteByDrag"].includes(type))return true;
 if(["historyUndo","historyRedo"].includes(type)&&(policy.ctrlAllowed===false||policy.backspaceAllowed===false||policy.deleteAllowed===false))return true;
 return false;
}
export function shouldWarnBeforeUnload(state){const status=String(state?.status||"");return ["running","saving","awaiting-result"].includes(status)||(status==="idle"&&Number(state?.sessionId)>0);}
export function parseServerStartTime(value){
 const raw=String(value??"").trim();
 if(!raw)return null;
 const normalized=raw.replace(" ","T");
 const timestamp=Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)?normalized:normalized+"Z");
 return Number.isFinite(timestamp)?timestamp:null;
}
const tokens=text=>String(text||"").match(/\S+|\s+/gu)||[];
function renderReference(text,currentWord,highlight){
 let index=0;return tokens(text).map(token=>{if(/^\s+$/u.test(token))return esc(token);const cls=highlight&&index===currentWord?' class="reference-word is-current"':' class="reference-word"';index++;return '<span'+cls+'>'+esc(token)+'</span>';}).join("");
}
function shell(){return `<main class="test-room"><header class="test-room-header"><a class="brand" href="${ROOT}/dashboard"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a><div class="test-room-title"><span id="test-exam">Loading examination…</span><small id="test-passage-title">Preparing passage</small></div><div class="test-room-clock"><span id="timer-caption">TIME REMAINING</span><strong id="test-clock">--:--</strong></div><a class="button button-outline button-small" id="test-exit" href="${ROOT}/dashboard">Exit test</a></header>
 <section class="test-room-content"><div class="test-instructions" id="test-instructions" role="status">Loading your configured exam session…</div><section class="test-reference-panel" id="reference-panel"><div class="test-panel-head"><span>REFERENCE PASSAGE</span><span id="reference-mode">SCREEN TO SCREEN</span></div><div class="test-reference" id="reference-text"></div></section>
 <section class="test-input-panel"><div class="test-panel-head"><span>YOUR TYPING AREA</span><span id="input-guidance">Exam rules are active</span></div><textarea id="test-input" rows="7" disabled spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Typing input area" placeholder="Select Start test to prepare your timed session."></textarea><div class="test-controls"><span id="test-input-status">No live speed or error statistics are shown during the test.</span><div><button class="button button-outline" id="test-start" type="button" hidden disabled>Retry session setup</button><button class="button button-outline" id="test-retype" type="button" hidden>Retype passage from beginning</button><button class="button button-primary" id="test-submit" type="button" disabled>Submit test</button></div></div></section>
 <div id="test-message" class="notice" hidden role="status"></div></section></main>`;}
export function isResultErrorCheckingPerformed(details={},result={}) {return flag(details.errorCheckingPerformed,true)&&flag(result.error_checking_performed,true);}
export function resultErrorLabel(row) {
 if(row.reportErrorLabel)return row.reportErrorLabel;
 const type=String(row.errorType||"").toLowerCase();
 if(row.status==="missing")return "OMITTED WORD · FULL";
 if(row.status==="extra")return "EXTRA WORD · FULL";
 if(type==="incomplete-word")return "INCOMPLETE WORD · FULL";
 if(row.status==="wrong"&&type==="transposition")return "WORD TRANSPOSITION · FULL";
 if(row.status==="wrong"&&type==="spelling")return "SPELLING ERROR · FULL";
 if((row.spacingError&&row.expected===row.typed)||type==="spacing")return "SPACING ERROR";if(row.status==="wrong")return "WRONG WORD · FULL";
 if(type==="spacing-merge"||type==="spacing-split"||row.spacingError)return "SPACING ERROR · HALF";
 if(type==="transposition")return "WORD TRANSPOSITION · HALF";
 if(type==="capitalization")return "CAPITALIZATION · HALF";
 if(type==="punctuation")return "PUNCTUATION · HALF";
 if(type==="case-and-punctuation")return "CASE + PUNCTUATION · HALF";
 if(type==="spelling")return "SPELLING ERROR · HALF";
 if(row.status==="partial")return "PARTIAL WORD · HALF";
 return type?type.replace(/-/g," ").toUpperCase():"WORD ERROR";
}
function renderDiffWord(row,side) {
 const value=String(side==="reference"?(row.expected??""):(row.typed??""));
 if(!value){const placeholder=row.status==="extra"&&side==="reference"?"— no reference —":row.status==="missing"&&side==="typed"?"— omitted —":"—";return '<span class="result-word-placeholder">'+placeholder+'</span>';}
 if(row.status==="missing"||row.status==="extra")return '<mark class="result-char-error">'+esc(value)+'</mark>';
 const diffs=Array.isArray(row.characterDiffs)?row.characterDiffs:[];
 if(row.status==="correct")return '<span class="result-char-correct">'+esc(value)+'</span>';
 if(!diffs.length)return '<mark class="result-char-error">'+esc(value)+'</mark>';
 return diffs.map(diff=>{
  const visible=side==="reference"?diff.expected:diff.typed;
  if(visible===undefined||visible===null||visible==="")return "";
  return diff.type==="equal"?'<span class="result-char-correct">'+esc(visible)+'</span>':'<mark class="result-char-error">'+esc(visible)+'</mark>';
 }).join("");
}
function renderSpacingDetail(row) {
 const spacing=row.spacingError;
 if(!spacing||typeof spacing!=="object")return "";
 const visible=value=>{const raw=String(value??"");return raw?raw.replace(/ /g,"[space]").replace(/\t/g,"[tab]").replace(/\r/g,"[cr]").replace(/\n/g,"[enter]"):"[none]";};
 return '<p class="result-error-detail"><strong>Spacing comparison</strong><span>Expected: '+esc(visible(spacing.expected))+'</span><span>Typed: '+esc(visible(spacing.typed))+'</span></p>';
}
function renderHighlightedPassage(sourceText,rows,side,unattemptedWords=0){const source=String(sourceText||"");const tokens=[...source.matchAll(/\S+/gu)].map(m=>({start:m.index,end:m.index+m[0].length}));const list=Array.isArray(rows)?rows:[];let cursor=0,out="";const clsFor=row=>{const base=row.status==="correct"?"word-correct":row.status==="missing"?"word-missing":row.status==="extra"?"word-extra":row.status==="partial"?"word-partial":"word-wrong";return row.spacingError?(row.status==="correct"?"word-spacing":base+" word-spacing"):base;};const tipFor=row=>row.spacingError?"Spacing error":row.status==="correct"?"Correct word":row.status==="missing"?("Omitted word: "+(row.expected||"")):row.status==="extra"?("Extra word typed: "+(row.typed||"")):row.status==="partial"?"Partial match":"Wrong / misspelled word";for(const row of list){const isRef=side==="reference";const startIndex=Number(isRef?(row.referenceStartIndex??row.expectedStartIndex??row.expectedIndex??row.startIndex):(row.typedStartIndex??row.actualStartIndex??row.typedIndex??row.startIndex));const spanCount=isRef?(row.expectedIndexEnd!=null&&row.expectedIndex!=null?Number(row.expectedIndexEnd)-Number(row.expectedIndex):undefined):(row.typedIndexEnd!=null&&row.typedIndex!=null?Number(row.typedIndexEnd)-Number(row.typedIndex):undefined);const count=Math.max(1,Number(isRef?(row.referenceWordCount??row.expectedWordCount??spanCount):(row.typedWordCount??row.actualWordCount??spanCount))||1);const cls=clsFor(row);if(!Number.isFinite(startIndex)||startIndex<0){if(isRef&&row.status==="extra")out+='<span class="word-placeholder word-extra" title="Extra word typed: '+esc(row.typed||"")+'">[extra]</span>';else if(!isRef&&row.status==="missing")out+='<span class="word-placeholder word-missing" title="Omitted word: '+esc(row.expected||"")+'">[omitted]</span>';continue;}const first=tokens[startIndex],last=tokens[Math.min(tokens.length-1,startIndex+count-1)];if(!first||!last)continue;if(first.start>cursor)out+=esc(source.slice(cursor,first.start));out+='<span class="word-token '+cls+'" title="'+esc(tipFor(row))+'">'+esc(source.slice(first.start,last.end))+'</span>';cursor=last.end;}if(cursor<source.length){const tail=esc(source.slice(cursor));out+=side==="reference"&&unattemptedWords>0?'<span class="word-unattempted">'+tail+'</span>':tail;}return out;} export function renderResultPage(payload,reference,typed,profileId,passageId){
 const result=payload.result||{},analysis=payload.analysis||{},details=payload.metrics||payload.score||{},summary=analysis.summary||{};
 const status=String(result.qualification||details.qualification||result.attempt_status||details.attemptStatus||"Result saved");
 const errorChecking=isResultErrorCheckingPerformed(details,result);
 const insufficientAttempt=details.attemptStatus==="insufficient-attempt"||result.attempt_status==="insufficient-attempt";
 const gate=value=>value===true?"Met":value===false?"Not met":value;
 const grossWpm=result.gross_wpm??details.tentativeWPM;
 const netWpm=result.net_wpm??details.actualWPM;
 const accuracy=result.accuracy??details.accuracy;
 const errorCount=result.total_errors??result.word_mistakes??details.errors??summary.wordErrorCount;
 const metricRows=[
  ["Gross speed",grossWpm==null?"—":Number(grossWpm).toFixed(2)+" WPM"],
  ["Net speed",errorChecking?(netWpm==null?"—":Number(netWpm).toFixed(2)+" WPM"):"Not evaluated"],
  ["Accuracy",errorChecking?(accuracy==null?"—":Number(accuracy).toFixed(2)+"%"):"Not evaluated"],
  ["Errors",errorChecking?(errorCount==null?"—":errorCount):"Not checked"],
  ["Keystrokes",details.typedKeystrokes??result.typed_keystrokes??"—"],
  ["Duration",details.durationSeconds==null?"—":Math.round(Number(details.durationSeconds))+" sec"]
 ];
 if(details.marksObtained!==null&&details.marksObtained!==undefined)metricRows.push(["Marks",details.marksObtained+(details.maximumMarks==null?"":"/"+details.maximumMarks)]);
 const wordStats=analysis.wordStats||{};
 for(const [label,value] of [["Correct words",wordStats.exactWords],["Words not attempted",wordStats.unattemptedWords],["Omitted words",wordStats.omissions],["Extra words",wordStats.extraWords],["Spacing errors",wordStats.spacingErrors]])if(value!==null&&value!==undefined)metricRows.push([label,Number(value).toLocaleString("en-IN")]);
 const metrics=metricRows.map(([label,value])=>'<article><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></article>').join("");
 const ruleRows=[
  ["Evaluation method",details.evaluationMode||details.scoringStrategy||result.scoring_strategy],
  ["Minimum qualifying net speed",details.minimumNetWPM??details.minimumWPM],
  ["Minimum keystrokes",details.minimumKeystrokes],
  ["Keystroke gate",gate(details.keystrokeGateMet)],
  ["Minimum net keystrokes/hour",details.minimumNetKeystrokesPerHour],
  ["Gross keystrokes/hour",details.grossKeystrokesPerHour],
  ["Net keystrokes/hour",details.netKeystrokesPerHour],
  ["Minimum accuracy",details.minimumAccuracy],
  ["Accuracy gate",gate(details.accuracyGateMet)],
  ["WPM gate",gate(details.wpmGateMet)],
  ["Minimum attempted words",details.minimumAttemptedWords],
  ["Minimum words gate",gate(details.minimumWordsMet)],
  ["Error percentage",details.errorPercentage],
  ["Error limit",details.errorLimit],
  ["Error gate",gate(details.errorGateMet)],
  ["Error checking",errorChecking?"Performed":"Not checked"],
  ["Ignored errors",details.ignoredErrors],
  ["Excess errors",details.excessErrors],
  ["Penalty words",details.penaltyWords],
  ["Full mistakes",details.fullMistakes],
  ["Half mistakes",details.halfMistakes],
  ["Total mistakes",details.totalMistakes],
  ["Penalty strokes",details.penaltyStrokes],
  ["Minimum qualifying marks",details.minimumMarks],
  ["Maximum marks",details.maximumMarks],
  ["Marks obtained",details.marksObtained],
  ["Deduction per error",details.deductionPerError],
  ["Total deduction",details.totalDeduction],
  ["Speed gate",gate(details.speedGateMet)],
  ["Marks gate",gate(details.marksGateMet)],
  ["Wrong words",details.wrongWords],
  
  
  ["Ignored extra words",details.ignoredExtraWords],
  ["Scored extra words",details.scoredExtraWords],
  ["Category required",details.categoryRequired===true?"Yes":details.categoryRequired===false?"No":null],
  ["Category used",details.categoryUsed],
  ["Category status",details.categoryStatus]
 ].filter(([,value])=>value!==null&&value!==undefined&&value!=="");
 const rulePanel=ruleRows.length?'<section class="result-section"><h2>Exam rules and qualification gates</h2><div class="result-rule-grid">'+ruleRows.map(([label,value])=>'<article><small>'+esc(label)+'</small><strong>'+esc(typeof value==="number"&&/deduction|percentage|accuracy/i.test(label)?Number(value).toFixed(2):value)+'</strong></article>').join("")+'</div></section>':'';
 const scoringStrategy=details.scoringStrategy||details.scoring_strategy||result.scoring_strategy;const rows=normalizeDiagnosticRows(Array.isArray(analysis.rows)?analysis.rows:[],scoringStrategy);
 const errors=rows.filter(row=>row.status!=="correct"||row.spacingError);
 const unattemptedWords=Math.max(0,Number(wordStats.unattemptedWords)||0);
 const unattemptedNote=errorChecking&&unattemptedWords>0?'<div class="notice">'+unattemptedWords.toLocaleString("en-IN")+' reference words were not reached before submission. They are shown separately from errors and are counted according to this profile’s scoring rules.</div>':"";
 const errorTable=!errorChecking
  ?'<div class="notice">'+(insufficientAttempt?"This was an insufficient attempt. Error checking was not performed; errors are not checked and no typing mistakes are reported.":"This profile uses its configured keystroke/threshold evaluation. Word-level error classification is not part of this scoring method.")+'</div>'
  :unattemptedNote+(errors.length
   ?'<div class="error-filter-bar" role="group" aria-label="Filter errors by type"><button type="button" class="error-filter-chip is-active" data-error-filter="all" aria-pressed="true">All</button><button type="button" class="error-filter-chip" data-error-filter="wrong" aria-pressed="false">Wrong</button><button type="button" class="error-filter-chip" data-error-filter="omitted" aria-pressed="false">Omitted</button><button type="button" class="error-filter-chip" data-error-filter="extra" aria-pressed="false">Extra</button><button type="button" class="error-filter-chip" data-error-filter="spacing" aria-pressed="false">Spacing</button></div><div class="result-error-list">'+errors.map(row=>'<article data-error-filter-type="'+(row.spacingError?"spacing":row.status==="missing"||row.status==="omitted"?"omitted":row.status==="extra"?"extra":"wrong")+'" class="result-error-row '+esc(row.status||"error")+'"><div class="result-error-word"><small>Reference</small><strong>'+renderDiffWord(row,"reference")+'</strong></div><div class="result-error-word"><small>Your entry</small><strong>'+renderDiffWord(row,"typed")+'</strong></div><span class="result-error-label">'+esc(resultErrorLabel(row))+'</span>'+renderSpacingDetail(row)+'</article>').join("")+'</div>'
   :unattemptedWords?"":'<div class="notice">No word-level differences were identified in the saved transcript.</div>');
 const savedInputMetrics=parseObject(payload.inputMetrics??result.input_metrics??{});const savedDisplayMode=["screen-to-screen","highlighted","paper-to-screen"].includes(savedInputMetrics.displayMode)?savedInputMetrics.displayMode:null;const retakeQuery=new URLSearchParams({mode:"exam"});if(savedDisplayMode)retakeQuery.set("displayMode",savedDisplayMode);
 const retake=profileId>0&&passageId>0?'<a class="button button-primary" href="'+ROOT+'/test/'+profileId+'/'+passageId+'?'+retakeQuery.toString()+'">Retake this passage</a>':'<a class="button button-primary" href="'+ROOT+'/exams">Choose an examination</a>';
 const backQuery=new URLSearchParams({profileId:String(profileId)});if(passageId>0)backQuery.set("passageId",String(passageId));
 const back=profileId>0?'<a class="button button-outline" href="'+ROOT+'/passages?'+backQuery.toString()+'">Back to passage library</a>':'<a class="button button-outline" href="'+ROOT+'/exams">Browse examinations</a>';
 const html='<main class="result-page"><header class="result-top"><a class="brand" href="'+ROOT+'/dashboard"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a><span class="result-status">'+esc(status)+'</span></header><section class="result-content"><p class="section-kicker">SERVER-EVALUATED ATTEMPT</p><h1>Your typing result</h1><p class="result-subtitle">'+esc(result.exam_name||result.examination_code||"Examination")+' · Passage '+esc(result.passage_number??"—")+'</p><div class="result-metrics">'+metrics+'</div><div class="notice">This report uses the server-scored attempt and the rule snapshot recorded when the test began. Qualification status: <strong>'+esc(status)+'</strong>.</div>'+rulePanel+'<section class="result-section"><h2>Error analysis</h2><p>Reference characters, submitted characters and evaluator classifications are compared below. Error treatment follows the saved examination rules.</p>'+errorTable+'</section><section class="result-section"><h2>Original and typed passage</h2><div class="result-color-legend" aria-label="Color legend"><span class="legend-chip word-correct">Correct</span><span class="legend-chip word-wrong">Wrong / Misspelled</span><span class="legend-chip word-missing">Omitted</span><span class="legend-chip word-extra">Extra</span><span class="legend-chip word-spacing">Spacing Error</span><span class="legend-chip word-partial">Partial</span><span class="legend-chip word-unattempted">Unattempted</span></div><div class="result-comparison"><article><h3>Original passage</h3><pre>'+(errorChecking?renderHighlightedPassage(reference,rows,"reference",unattemptedWords):esc(reference||""))+'</pre></article><article><h3>Your submission</h3><pre>'+(errorChecking?renderHighlightedPassage(typed,rows,"typed",0):esc(typed||""))+'</pre></article></div></section><div class="result-actions">'+retake+back+'<button type="button" class="button button-outline" id="result-print-report">Print report</button><a class="button button-quiet" href="'+ROOT+'/results">All results</a></div></section></main>';
 const appEl=document.getElementById("app");appEl.innerHTML=html;if(typeof appEl.querySelectorAll==="function"){const chips=appEl.querySelectorAll(".error-filter-chip"),errRows=appEl.querySelectorAll(".result-error-row");chips.forEach(chip=>chip.addEventListener("click",()=>{const filter=chip.getAttribute("data-error-filter")||"all";chips.forEach(c=>{const active=c===chip;c.classList.toggle("is-active",active);c.setAttribute("aria-pressed",String(active));});errRows.forEach(row=>{const type=row.getAttribute("data-error-filter-type")||"wrong";row.hidden=filter!=="all"&&type!==filter;});}));if(typeof appEl.querySelector==="function"){const printBtn=appEl.querySelector("#result-print-report");if(printBtn)printBtn.addEventListener("click",()=>window.print?.());}const panes=appEl.querySelectorAll(".result-comparison pre");if(panes.length===2){const [leftPane,rightPane]=panes;let syncLock=false,syncRaf=null;const syncScroll=(src,dst)=>{if(syncLock)return;syncLock=true;if(syncRaf)cancelAnimationFrame(syncRaf);syncRaf=requestAnimationFrame(()=>{const maxSrc=src.scrollHeight-src.clientHeight,maxDst=dst.scrollHeight-dst.clientHeight;if(maxSrc>0&&maxDst>0)dst.scrollTop=(src.scrollTop/maxSrc)*maxDst;syncLock=false;syncRaf=null;});};leftPane.addEventListener("scroll",()=>syncScroll(leftPane,rightPane),{passive:true});rightPane.addEventListener("scroll",()=>syncScroll(rightPane,leftPane),{passive:true});}}
}
export async function renderTest(profileId,passageId){
 if(!readStudentToken()){location.assign(ROOT+"/login?redirect="+encodeURIComponent(location.pathname+location.search));return;}
 const root=document.getElementById("app");root.innerHTML='<div class="state-screen">Preparing your examination workspace…</div>';
 let passage;
 try{const response=await api("/api/practice/passages/"+passageId+"?profileId="+profileId);passage=response.passage;if(!passage)throw new Error("Published passage is not available for this examination profile.");}
 catch(error){root.innerHTML='<main class="container section"><div class="notice" data-kind="error">'+esc(error?.message||"Something went wrong. Please try again.")+'</div><a class="button button-outline" href="'+ROOT+'/passages?profileId='+profileId+'">Back to passage library</a></main>';return;}
 const policy=resolveTimedSessionPolicy({exam:passage,attemptMode:"exam"});
 const duration=Number(policy.durationSeconds);
 if(!Number.isFinite(duration)||duration<=0){root.innerHTML='<main class="container section"><div class="notice" data-kind="error">This profile does not have a verified timed duration. The attempt cannot be started.</div></main>';return;}
 const config=parseObject(passage.profile_configuration);
 const native=getNativeExamProfile(passage)||null,hcm=getDelhiPoliceHcmProfile(passage),awotpo=getDelhiPoliceAwotpoProfile(passage),aiims=getAiimsCreProfile(passage),ahc=getAhcTypingProfile(passage),up=getUpPoliceTypingProfile(passage);
 const requestedDisplayMode=new URLSearchParams(location.search).get("displayMode");
 const displayMode=resolvePracticeDisplayMode({...passage,code:passage.exam_code},requestedDisplayMode);
 const retypeAllowed=native?.retypeAllowed===true||hcm?.retypeAllowed===true||awotpo?.retypeAllowed===true||up?.retypeAllowed===true;
 const backspaceAllowed=native?native.backspaceRule!=="disabled":hcm?true:awotpo?awotpo.backspaceAllowed!==false:(aiims||ahc)?(ahc?.backspaceAllowed??aiims?.backspaceAllowed)!==false:up?up.backspaceAllowed===true:Number(passage.backspace_allowed)!==0;
 const deleteAllowed=native?native.deleteAllowed:(hcm?hcm.deleteAllowed:awotpo?awotpo.deleteAllowed:(aiims||ahc)?false:up?up.deleteAllowed===true:Number(passage.delete_allowed)===1);
 const arrowsAllowed=native?native.arrowKeysAllowed===true:(hcm?hcm.arrowKeysAllowed:awotpo?awotpo.arrowKeysAllowed:(aiims||ahc)?false:up?up.arrowKeysAllowed===true:Number(passage.arrow_keys_allowed)===1);
 const pasteDisabled=native?native.pasteDisabled!==false:awotpo?awotpo.pasteDisabled!==false:(aiims||ahc)?true:up?up.pasteDisabled!==false:Number(passage.paste_disabled)!==0;
 const enterAllowed=ahc?.enterAllowed!==false,tabAllowed=ahc?.tabAllowed!==false,escapeAllowed=ahc?.escapeAllowed!==false,ctrlAllowed=up?up.ctrlAllowed===true:ahc?.ctrlAllowed!==false;
 const blockDoubleSpaces=native?.blockDoubleSpaces===true;
 const autoScroll=native?.autoScrollEnabled===true||aiims?.autoScrollEnabled===true||ahc?.autoScrollEnabled===true||hcm?.autoScrollEnabled===true||awotpo?.autoScrollEnabled===true||up?.autoScrollEnabled===true||config.autoScrollEnabled===true;
 const isPaper=displayMode==="paper-to-screen";
 root.innerHTML=shell();
 const $=id=>document.getElementById(id);
 $("test-exam").textContent=passage.exam_name||passage.exam_code;
 $("test-passage-title").textContent="Passage "+String(passage.passage_number).padStart(2,"0")+" · "+(passage.title||"Typing assessment");
 $("test-clock").textContent=formatTime(duration);
 $("reference-mode").textContent=displayMode.replace(/-/g," ").toUpperCase();
 $("test-instructions").textContent=isPaper?"Paper-to-screen mode is configured for this examination. Print the A4 reference before typing; the timed countdown starts with your first character. The reference is hidden during the attempt.":"Your profile rules are active. The timed countdown starts with your first character. Live WPM and error counts are intentionally hidden.";
 $("reference-text").innerHTML=isPaper?"<p class='paper-reference-note'>Use your printed reference passage. The reference text is not displayed during this test.</p>":renderReference(passage.content||"",0,displayMode==="highlighted");
 let referenceWordNodes=Array.from(document.querySelectorAll("#reference-text .reference-word"));
 let activeReferenceNode=referenceWordNodes.find(node=>node.classList.contains("is-current"))||null;
 const refreshReferenceNodes=()=>{referenceWordNodes=Array.from(document.querySelectorAll("#reference-text .reference-word"));activeReferenceNode=referenceWordNodes.find(node=>node.classList.contains("is-current"))||null;};
 $("reference-panel").hidden=isPaper;
 if(isPaper){const pdfButton=document.createElement("button");pdfButton.id="download-paper-reference";pdfButton.type="button";pdfButton.className="button button-outline button-small";pdfButton.textContent="Download single-page A4 PDF";$("test-instructions").append(" ",pdfButton);pdfButton.addEventListener("click",async()=>{const label=pdfButton.textContent;pdfButton.disabled=true;pdfButton.textContent="Preparing A4 PDF…";try{await downloadPassageA4Pdf(passage,{exam_name:passage.exam_name||passage.exam_code,defaultFontFamily:hcm?.defaultFontFamily||native?.defaultFontFamily||aiims?.defaultFontFamily||(aiims?.language==="Hindi"||ahc?.language==="Hindi"||up?.language==="Hindi"?"mangal":null)});}catch(error){notify(error?.message||"Could not prepare the A4 reference PDF.","error");}finally{pdfButton.disabled=false;pdfButton.textContent=label;}});}
 $("input-guidance").textContent=[backspaceAllowed?"Backspace allowed":"Backspace disabled",pasteDisabled?"Paste disabled":"Paste allowed"].join(" · ");
 const input=$("test-input"),start=$("test-start"),retype=$("test-retype"),submit=$("test-submit"),clock=$("test-clock"),message=$("test-message");
 const referenceWords=(String(passage.content||"").match(/\S+/gu)||[]);
 const referenceWordCount=referenceWords.length;
 const expectedLastWord=referenceWords.at(-1)||"";
 const state={sessionId:null,status:"ready",startAt:null,serverClockOffset:0,timer:null,startPromise:null,sessionCompleted:false,completedTranscript:"",resultId:null,elapsed:0,completedPasses:[],lastRetypeCheckText:null,lastRetypeCheckResult:false,metrics:{textInputEvents:0,backspacePresses:0,deletePresses:0,enterPresses:0,tabPresses:0,retypePasses:0}};
 const notify=(text,kind="info")=>{message.hidden=!text;message.dataset.kind=kind;message.textContent=text||"";};
 const remaining=()=>state.startAt===null?duration:Math.max(0,duration-Math.floor(((Date.now()+state.serverClockOffset)-state.startAt)/1000));
 const updateRetype=()=>{if(!retypeAllowed||state.status!=="running"||remaining()<=0||state.completedPasses.length>=10){retype.hidden=true;return;}const text=input.value;if(!text.trim()){retype.hidden=true;state.lastRetypeCheckText=null;state.lastRetypeCheckResult=false;return;}if(!hasReachedRetypeBoundary(text,referenceWordCount,expectedLastWord)){retype.hidden=true;return;}if(state.lastRetypeCheckText===text){retype.hidden=!state.lastRetypeCheckResult;return;}state.lastRetypeCheckText=text;const check=analyzeTyping(passage.content,text);state.lastRetypeCheckResult=isCompleteRetypePass(check);retype.hidden=!state.lastRetypeCheckResult;};
 const updateTimer=()=>{const seconds=remaining();clock.textContent=formatTime(seconds);clock.dataset.urgent=String(seconds<=60);submit.disabled=state.status!=="running"||(!policy.allowEarlySubmission&&seconds>0);if(seconds<=0)retype.hidden=true;if(seconds<=0&&state.status==="running")finish();};
 async function startServerTimer(){if(state.startPromise)return state.startPromise;state.startPromise=api("/api/practice/sessions/"+state.sessionId+"/start",{method:"POST"});try{const started=await state.startPromise;const serverTime=started.session?.typing_started_at||started.session?.started_at||"";const parsed=parseServerStartTime(serverTime);const serverNow=parseServerStartTime(started.session?.server_now);if(parsed===null||serverNow===null)throw new Error("The server did not return valid typing start and clock timestamps. Retry session setup.");state.serverClockOffset=serverNow-Date.now();state.startAt=parsed;if(state.status==="idle")state.status="running";if(state.timer){clearInterval(state.timer);state.timer=null;}state.timer=setInterval(updateTimer,1000);updateTimer();}catch(error){state.startPromise=null;state.status="idle";input.disabled=true;start.hidden=false;start.disabled=false;start.textContent="Retry timer start";notify(error?.message||"Something went wrong. Please try again.","error");throw error;}}
 async function begin(){if(state.status!=="ready")return;start.disabled=true;try{const data=await api("/api/practice/sessions",{method:"POST",body:JSON.stringify({passageId:Number(passage.id),passageNumber:Number(passage.passage_number),examProfileId:Number(passage.profile_id),attemptMode:"exam"})});state.sessionId=Number(data.session?.id);if(!state.sessionId)throw new Error("The server did not create a valid practice session.");state.status="running";input.disabled=false;input.placeholder="Begin typing the reference passage…";start.hidden=true;input.focus();notify(isPaper?"Session prepared. Print the A4 reference before typing; the countdown starts with your first character.":"Session prepared. The countdown starts with your first character.","success");}catch(error){start.hidden=false;start.disabled=false;start.textContent=state.sessionId?"Retry timer start":"Retry session setup";notify(error?.message||"Something went wrong. Please try again.","error");}}
 async function sessionWasCompleted(transcript){
  const data=await api("/api/practice/sessions");
  const saved=(data.sessions||[]).find(item=>Number(item.id)===state.sessionId);
  return saved?.status==="completed"&&String(saved.typed_text??"")===transcript;
 }
 async function ensureSavedResult(){
  if(state.resultId)return state.resultId;
  try{
   const saved=await api("/api/results",{method:"POST",body:JSON.stringify({examinationProfileId:Number(passage.profile_id),examinationCode:passage.exam_code,passageId:Number(passage.id),passageNumber:Number(passage.passage_number),sessionId:state.sessionId})});
   state.resultId=Number(saved.result?.id)||null;
  }catch(error){
   const existingId=Number(error.payload?.resultId);
   if(error.status===409&&Number.isSafeInteger(existingId)&&existingId>0)state.resultId=existingId;
   else throw error;
  }
  if(!state.resultId)throw new Error("The server did not return a saved result ID. Retry to recover the completed attempt.");
  return state.resultId;
 }
 async function finish(){
  if(!["running","awaiting-result"].includes(state.status))return;
  if(!state.startAt&&!state.sessionCompleted){notify("Start typing before submitting the test.");return;}
  state.status="saving";
  if(state.timer){clearInterval(state.timer);state.timer=null;}
  submit.disabled=true;
  input.disabled=true;
  notify(state.sessionCompleted?"Your attempt is submitted. Recovering its saved result…":"Submitting and evaluating your attempt on the server…");
  const finalPass=input.value.trimEnd();
  const transcript=state.completedTranscript||(state.completedPasses.length?[...state.completedPasses,finalPass].join(" "):finalPass);
  try{
   if(!state.sessionCompleted){
    const payload={typedText:transcript,inputMetrics:{...state.metrics,retypePasses:state.completedPasses.length,completedPassLengths:state.completedPasses.map(pass=>pass.length),displayMode},status:"completed"};
    try{
     await api("/api/practice/sessions/"+state.sessionId,{method:"PATCH",body:JSON.stringify(payload)});
     state.sessionCompleted=true;
     state.completedTranscript=transcript;
    }catch(error){
     let recovered=false;
     try{recovered=await sessionWasCompleted(transcript);}catch{}
     if(!recovered)throw error;
     state.sessionCompleted=true;
     state.completedTranscript=transcript;
    }
   }
   const resultId=await ensureSavedResult();
   const report=await api("/api/results/"+resultId+"/analysis");
   state.status="completed";
   cleanupTimer();removeUnloadListeners();renderResultPage(report,report.referenceText??passage.content,report.typedText??transcript,profileId,passageId);
  }catch(error){
   state.status=state.sessionCompleted?"awaiting-result":"running";
   input.disabled=state.sessionCompleted;
   submit.disabled=state.sessionCompleted?false:!policy.allowEarlySubmission&&remaining()>0;
   submit.textContent=state.sessionCompleted?"Retry result →":"Retry submission →";
   notify(state.sessionCompleted?(error?.message||"Something went wrong. Please try again.")+" Your attempt is already submitted. Retry to retrieve its saved result.":error?.message||"Something went wrong. Please try again.","error");
   if(!state.sessionCompleted&&state.startAt&&remaining()>0&&!state.timer)state.timer=setInterval(updateTimer,1000);
  }
 }
 start.addEventListener("click",()=>{if(state.sessionId){startServerTimer().then(()=>{start.hidden=true;input.disabled=false;input.focus();}).catch(()=>{});return;}begin();});submit.addEventListener("click",finish);
 retype.addEventListener("click",()=>{if(!retypeAllowed||state.status!=="running"||remaining()<=0)return;const check=analyzeTyping(passage.content,input.value);if(!isCompleteRetypePass(check))return;if(state.completedPasses.length>=10)return;state.completedPasses.push(input.value.trimEnd());state.metrics.retypePasses=state.completedPasses.length;state.lastRetypeCheckText=null;state.lastRetypeCheckResult=false;input.value="";retype.hidden=true;$("reference-text").innerHTML=renderReference(passage.content,0,displayMode==="highlighted");refreshReferenceNodes();input.focus();notify("Passage restarted. The original examination timer continues.","success");});
 input.addEventListener("keydown",event=>{
  if(event.key==="Backspace"){if(!backspaceAllowed)event.preventDefault();else state.metrics.backspacePresses++;}
  if(event.key==="Delete"){if(!deleteAllowed)event.preventDefault();else state.metrics.deletePresses++;}
  if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(event.key)&&!arrowsAllowed)event.preventDefault();
  if((event.ctrlKey||event.metaKey)&&!ctrlAllowed){event.preventDefault();return;}
  if((event.ctrlKey||event.metaKey)&&((event.key.toLowerCase()==="x"&&!deleteAllowed)||(["z","y"].includes(event.key.toLowerCase())&&(!backspaceAllowed||!deleteAllowed)))){event.preventDefault();return;}
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="v"&&pasteDisabled)event.preventDefault();
  if(event.key==="Enter"){if(enterAllowed)state.metrics.enterPresses++;else event.preventDefault();}
  if(event.key==="Escape"||event.key==="Esc"||event.code==="Escape"){if(document.body.classList.contains("typing-focus-mode")){event.preventDefault();event.stopPropagation();document.body.classList.remove("typing-focus-mode");const fb=$("test-focus-toggle");if(fb){fb.textContent="Focus";fb.setAttribute("aria-pressed","false");}try{if(document.fullscreenElement)document.exitFullscreen?.()?.catch?.(()=>{});}catch{}return;}if(!escapeAllowed)event.preventDefault();}
  if(event.key==="Tab"){event.preventDefault();if(!tabAllowed)return;const a=input.selectionStart,b=input.selectionEnd;input.setRangeText("\t",a,b,"end");input.dispatchEvent(new Event("input",{bubbles:true}));state.metrics.tabPresses++;}
  if(event.key===" "&&blockDoubleSpaces){const pos=input.selectionStart;if(input.value[pos-1]===" "||input.value[pos]===" ")event.preventDefault();}
 });
 input.addEventListener("paste",event=>{if(pasteDisabled){event.preventDefault();if(message)notify("Paste is disabled in exam mode.","warning");}});
 input.addEventListener("copy",event=>{if(pasteDisabled)event.preventDefault();});
 input.addEventListener("cut",event=>{if(pasteDisabled||!deleteAllowed)event.preventDefault();});
 input.addEventListener("beforeinput",event=>{if(isBlockedEditingInputType(event.inputType,{pasteDisabled,backspaceAllowed,deleteAllowed,ctrlAllowed})){event.preventDefault();notify("This editing action is disabled by the examination profile.","warning");}});
 input.addEventListener("drop",event=>{if(pasteDisabled){event.preventDefault();notify("Dropping text is disabled for this examination.","warning");}});
 let scrollRaf=null;let cachedWordCount=0;let lastTypedLen=0;let lastTypedValue="";const scheduleScroll=node=>{if(scrollRaf)cancelAnimationFrame(scrollRaf);scrollRaf=requestAnimationFrame(()=>{scrollRaf=null;if(node&&node.isConnected)node.scrollIntoView({block:"nearest",behavior:"auto"});});}; input.addEventListener("input",async()=>{
  if(state.status!=="running")return;state.metrics.textInputEvents++;
  if(!state.startAt){try{await startServerTimer();}catch{return;}}
  updateRetype();
  if(!isPaper&&(displayMode==="highlighted"||autoScroll)){const val=input.value;let wordCount;if(val.length===lastTypedLen+1&&val.startsWith(lastTypedValue)&&!/\s/.test(val[val.length-1])){wordCount=cachedWordCount;}else{wordCount=countCompletedWords(val);cachedWordCount=wordCount;}lastTypedLen=val.length;lastTypedValue=val;const target=referenceWordNodes[Math.max(0,wordCount)];if(target){if(target!==activeReferenceNode){if(displayMode==="highlighted"){activeReferenceNode?.classList.remove("is-current");target.classList.add("is-current");}activeReferenceNode=target;if(autoScroll)scheduleScroll(target);}}else if(activeReferenceNode){activeReferenceNode.classList.remove("is-current");activeReferenceNode=null;}}
 });
 $("test-exit").addEventListener("click",async event=>{if(state.status==="awaiting-result"){event.preventDefault();notify("Your attempt has been submitted. Retry result recovery before leaving this page.","warning");return;}if(state.status==="running"||state.status==="saving"){event.preventDefault();if(!confirm("Exit this active test? Your current attempt will be abandoned."))return;cleanupTimer();removeUnloadListeners();if(state.sessionId){try{await api("/api/practice/sessions/"+state.sessionId,{method:"PATCH",body:JSON.stringify({status:"abandoned"})});}catch{}}location.assign(ROOT+"/passages?profileId="+profileId);}});
 const cleanupTimer=()=>{if(state.timer){clearInterval(state.timer);state.timer=null;}if(scrollRaf){cancelAnimationFrame(scrollRaf);scrollRaf=null;}};
 const protectActiveAttempt=event=>{if(shouldWarnBeforeUnload(state)){event.preventDefault();event.returnValue="";}};
 const pauseTimerForPageHide=()=>cleanupTimer();
 const resumeTimerAfterPageShow=event=>{if(event.persisted&&state.status==="running"&&state.startAt!==null&&!state.timer){state.timer=setInterval(updateTimer,1000);updateTimer();}};
 const removeUnloadListeners=()=>{window.removeEventListener("beforeunload",protectActiveAttempt);window.removeEventListener("pagehide",pauseTimerForPageHide);window.removeEventListener("pageshow",resumeTimerAfterPageShow);};
 window.addEventListener("beforeunload",protectActiveAttempt);window.addEventListener("pagehide",pauseTimerForPageHide);window.addEventListener("pageshow",resumeTimerAfterPageShow);
const FONT_SCALE_KEY="tsz_typing_font_scale",FONT_SCALE_MIN=0.85,FONT_SCALE_MAX=1.4,FONT_SCALE_STEP=0.1;const clampFontScale=v=>{const n=Number(v);if(!Number.isFinite(n))return 1;return Math.round(Math.min(FONT_SCALE_MAX,Math.max(FONT_SCALE_MIN,n))*100)/100;};const readStoredFontScale=()=>{try{const raw=localStorage.getItem(FONT_SCALE_KEY);return raw===null?1:clampFontScale(raw);}catch{return 1;}};let currentFontScale=readStoredFontScale();const headerEl=document.querySelector(".test-room-header"),exitEl=$("test-exit");let fontDecBtn=null,fontPctEl=null,fontIncBtn=null,focusBtn=null;const applyFontScale=next=>{currentFontScale=clampFontScale(next);document.documentElement.style.setProperty("--typing-font-scale",String(currentFontScale));if(fontPctEl)fontPctEl.textContent=Math.round(currentFontScale*100)+"%";if(fontDecBtn)fontDecBtn.disabled=currentFontScale<=FONT_SCALE_MIN;if(fontIncBtn)fontIncBtn.disabled=currentFontScale>=FONT_SCALE_MAX;try{localStorage.setItem(FONT_SCALE_KEY,String(currentFontScale));}catch{}};if(headerEl){const toolbar=document.createElement("div");toolbar.className="test-toolbar-controls";const fontGroup=document.createElement("div");fontGroup.className="test-font-controls";fontGroup.setAttribute("role","group");fontGroup.setAttribute("aria-label","Font size controls");fontDecBtn=document.createElement("button");fontDecBtn.type="button";fontDecBtn.className="test-font-btn";fontDecBtn.id="test-font-decrease";fontDecBtn.setAttribute("aria-label","Decrease font size");fontDecBtn.textContent="A\u2212";fontPctEl=document.createElement("span");fontPctEl.className="test-font-scale";fontPctEl.id="test-font-scale";fontPctEl.setAttribute("aria-live","polite");fontIncBtn=document.createElement("button");fontIncBtn.type="button";fontIncBtn.className="test-font-btn";fontIncBtn.id="test-font-increase";fontIncBtn.setAttribute("aria-label","Increase font size");fontIncBtn.textContent="A+";fontGroup.append(fontDecBtn,fontPctEl,fontIncBtn);focusBtn=document.createElement("button");focusBtn.type="button";focusBtn.className="test-focus-toggle";focusBtn.id="test-focus-toggle";focusBtn.setAttribute("aria-pressed","false");focusBtn.textContent="Focus";toolbar.append(fontGroup,focusBtn);if(exitEl)headerEl.insertBefore(toolbar,exitEl);else headerEl.append(toolbar);fontDecBtn.addEventListener("click",()=>applyFontScale(currentFontScale-FONT_SCALE_STEP));fontIncBtn.addEventListener("click",()=>applyFontScale(currentFontScale+FONT_SCALE_STEP));}applyFontScale(currentFontScale);const syncFocusUi=()=>{const active=document.body.classList.contains("typing-focus-mode");if(focusBtn){focusBtn.textContent=active?"Exit focus":"Focus";focusBtn.setAttribute("aria-pressed",String(active));}};const exitFocusMode=()=>{document.body.classList.remove("typing-focus-mode");syncFocusUi();try{if(document.fullscreenElement)document.exitFullscreen?.()?.catch?.(()=>{});}catch{}};const enterFocusMode=()=>{document.body.classList.add("typing-focus-mode");syncFocusUi();try{const target=document.documentElement;if(!document.fullscreenElement&&target.requestFullscreen)target.requestFullscreen()?.catch?.(()=>{});}catch{}};const toggleFocusMode=()=>{if(document.body.classList.contains("typing-focus-mode"))exitFocusMode();else enterFocusMode();};if(focusBtn)focusBtn.addEventListener("click",toggleFocusMode);const onFullscreenChange=()=>{if(!document.fullscreenElement&&document.body.classList.contains("typing-focus-mode")){document.body.classList.remove("typing-focus-mode");syncFocusUi();}};document.addEventListener("fullscreenchange",onFullscreenChange);if(!window.__tszFocusEscapeBound){window.__tszFocusEscapeBound=true;document.addEventListener("keydown",event=>{if((event.key==="Escape"||event.key==="Esc"||event.code==="Escape")&&document.body?.classList?.contains("typing-focus-mode")){event.preventDefault();event.stopPropagation();document.body.classList.remove("typing-focus-mode");const fb=document.getElementById("test-focus-toggle");if(fb){fb.textContent="Focus";fb.setAttribute("aria-pressed","false");}try{if(document.fullscreenElement)document.exitFullscreen?.()?.catch?.(()=>{});}catch{}}},true);}const inputHead=document.querySelector(".test-input-panel .test-panel-head");const capsWarning=document.createElement("span");capsWarning.id="caps-lock-warning";capsWarning.className="caps-lock-warning";capsWarning.hidden=true;capsWarning.setAttribute("role","status");capsWarning.setAttribute("aria-live","polite");capsWarning.textContent="Caps Lock ON";if(inputHead){const meta=document.createElement("div");meta.className="test-input-head-meta";const guide=$("input-guidance");if(guide)meta.append(capsWarning,guide);else meta.append(capsWarning);inputHead.append(meta);}const updateCapsLock=event=>{const on=Boolean(event?.getModifierState?.("CapsLock"));capsWarning.hidden=!on;};const hideCapsLock=()=>{capsWarning.hidden=true;};input.addEventListener("keydown",updateCapsLock);input.addEventListener("keyup",updateCapsLock);input.addEventListener("blur",hideCapsLock);const cleanupInterfaceControls=()=>{document.removeEventListener("fullscreenchange",onFullscreenChange);input.removeEventListener("keydown",updateCapsLock);input.removeEventListener("keyup",updateCapsLock);input.removeEventListener("blur",hideCapsLock);exitFocusMode();uiObserver?.disconnect();};const uiObserver=typeof MutationObserver!=="undefined"?new MutationObserver(()=>{if(!input.isConnected&&!document.getElementById("test-input"))cleanupInterfaceControls();}):null;if(uiObserver)uiObserver.observe(root,{childList:true});window.addEventListener("pagehide",cleanupInterfaceControls,{once:true});  start.hidden=true;begin();
}
