import {api,readStudentToken} from "./api.js";
import {escapeHtml} from "./catalogue.js";
import {renderResultPage} from "./test.js";
import {studentShell,bindStudentLogout} from "./student-shell.js";
const esc=escapeHtml,currentPath=typeof location!=="undefined"?location.pathname:"/rebuild",ROOT=currentPath.startsWith("/rebuild")?"/rebuild":"";
function guard(){if(!readStudentToken()){location.assign(ROOT+"/login?redirect="+encodeURIComponent(location.pathname+location.search));return false;}return true;}
export async function renderResults(){
 if(!guard())return;const app=document.getElementById("app");app.innerHTML='<div class="state-screen">Loading result history…</div>';
 try{const data=await api("/api/results?limit=100");const rows=data.results||[];const list=rows.length?rows.map(r=>'<a class="history-row" href="'+ROOT+'/results/'+Number(r.id)+'"><span><strong>'+esc(r.exam_name||r.examination_code||"Typing examination")+'</strong><small>Passage '+esc(r.passage_number??"—")+' · '+esc(r.created_at||"")+'</small></span><span><strong>'+esc(r.net_wpm??"—")+' WPM</strong><small>'+esc(r.accuracy??"—")+'% accuracy</small></span><span class="history-status">'+esc(r.qualification||"Evaluated")+'</span><span class="history-arrow">→</span></a>').join(""):'<div class="notice">No completed results yet. Start a timed practice attempt to build your result history.</div>';
 app.innerHTML=studentShell("Results",'<div class="student-section-head"><div><p class="section-kicker">VERIFIED ATTEMPT HISTORY</p><h2>Your results</h2><p>Each report is reconstructed from the saved attempt transcript and immutable exam-rule snapshot where available.</p></div></div><div class="history-list">'+list+'</div>');bindStudentLogout();}
 catch(error){app.innerHTML=studentShell("Results",'<div class="notice" data-kind="error">'+esc(error.message)+'</div>');bindStudentLogout();}
}
export async function renderResultDetail(resultId){
 if(!guard())return;const app=document.getElementById("app");app.innerHTML='<div class="state-screen">Loading result report…</div>';
 try{const report=await api("/api/results/"+encodeURIComponent(resultId)+"/analysis");const profileId=Number(report.result?.examination_profile_id)||0;const passageId=Number(report.result?.passage_id)||0;renderResultPage(report,report.referenceText||"",report.typedText||"",profileId,passageId);}
 catch(error){app.innerHTML=studentShell("Result report",'<div class="notice" data-kind="error">'+esc(error.message)+'</div><a class="button button-outline" href="'+ROOT+'/results">Back to results</a>');bindStudentLogout();}
}
export async function renderAnalytics(){
 if(!guard())return;const app=document.getElementById("app");app.innerHTML='<div class="state-screen">Calculating your progress…</div>';
 try{const [summaryData,history]=await Promise.all([api("/api/student/dashboard-summary"),api("/api/results?limit=100")]);const s=summaryData.summary||{},rows=history.results||[];const avg=Number(s.averageNetWpm)||0,best=Number(s.bestNetWpm)||0;const recent=rows.slice(0,12).reverse();const max=Math.max(1,...recent.map(r=>Number(r.net_wpm)||0));const bars=recent.length?recent.map((r,i)=>'<div class="trend-column" title="'+esc(r.exam_name||r.examination_code)+' · '+esc(r.net_wpm??0)+' WPM"><span style="height:'+Math.max(4,Math.round((Number(r.net_wpm||0)/max)*100))+'%"></span><small>'+(i+1)+'</small></div>').join(""):'<div class="notice">Complete a few timed attempts to build a speed trend.</div>';
 const distribution=[["Completed attempts",s.totalTests??0],["Practice time",Math.round((Number(s.practiceSeconds)||0)/60)+" min"],["Average net speed",avg?avg.toFixed(1)+" WPM":"—"],["Best net speed",best?best.toFixed(1)+" WPM":"—"]];
 app.innerHTML=studentShell("Analytics",'<div class="student-section-head"><div><p class="section-kicker">PERFORMANCE INSIGHTS</p><h2>Progress over time</h2><p>Metrics use verified server-scored attempts.</p></div></div><div class="student-metrics">'+distribution.map(([l,v])=>'<article class="student-metric"><span>'+l+'</span><strong>'+esc(v)+'</strong><small>Verified account data</small></article>').join("")+'</div><section class="trend-panel"><div><h2>Recent net speed</h2><p>Latest completed attempts, in chronological order.</p></div><div class="trend-chart">'+bars+'</div></section><div class="notice" style="margin-top:18px">Accuracy and qualification trends are available in individual result reports. Legacy or unverifiable attempts are excluded from verified aggregate metrics.</div>');bindStudentLogout();}
 catch(error){app.innerHTML=studentShell("Analytics",'<div class="notice" data-kind="error">'+esc(error.message)+'</div>');bindStudentLogout();}
}
