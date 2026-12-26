(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const api=async(url)=>{const r=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Unable to load analytics.');return d;};
function drawLine(id,values,color,unit){
 const canvas=$('#'+id),ctx=canvas.getContext('2d'),width=Math.max(280,canvas.clientWidth||280),height=210,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.height=height+'px';ctx.scale(dpr,dpr);ctx.clearRect(0,0,width,height);
 if(values.length<2){ctx.fillStyle='#718096';ctx.font='13px IBM Plex Sans';ctx.textAlign='center';ctx.fillText(values.length?'One recorded attempt; add more to see a trend':'No recorded data yet',width/2,height/2);return;}
 const min=Math.min(...values),max=Math.max(...values),range=Math.max(1,max-min),pad={x:30,y:24};
 ctx.strokeStyle='#e6edf5';ctx.lineWidth=1;
 for(let i=0;i<=4;i++){const y=pad.y+(height-pad.y*2)*i/4;ctx.beginPath();ctx.moveTo(pad.x,y);ctx.lineTo(width-pad.x,y);ctx.stroke();}
 ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
 values.forEach((value,index)=>{const x=pad.x+(width-pad.x*2)*(index/(values.length-1)),y=height-pad.y-(value-min)/range*(height-pad.y*2);if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});
 ctx.stroke();
 values.forEach((value,index)=>{const x=pad.x+(width-pad.x*2)*(index/(values.length-1)),y=height-pad.y-(value-min)/range*(height-pad.y*2);ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,3.5,0,Math.PI*2);ctx.fill();});
 ctx.fillStyle='#718096';ctx.font='10px IBM Plex Sans';ctx.textAlign='center';ctx.fillText('Recorded '+unit.toLowerCase(),width/2,height-5);
}
function drawBars(id,buckets){
 const canvas=$('#'+id),ctx=canvas.getContext('2d'),width=Math.max(280,canvas.clientWidth||280),height=180,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.height=height+'px';ctx.scale(dpr,dpr);ctx.clearRect(0,0,width,height);
 if(!buckets.some(x=>x.count>0)){ctx.fillStyle='#718096';ctx.font='13px IBM Plex Sans';ctx.textAlign='center';ctx.fillText('No attempts recorded in the last 6 weeks',width/2,height/2);return;}
 const max=Math.max(1,...buckets.map(x=>x.count)),pad=26,gap=14,barWidth=(width-pad*2-gap*(buckets.length-1))/buckets.length;
 buckets.forEach((item,index)=>{
  const x=pad+index*(barWidth+gap),barHeight=item.count/max*(height-pad*2),y=height-pad-barHeight;
  ctx.fillStyle='#2563eb';ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,barWidth,barHeight,5);else ctx.rect(x,y,barWidth,barHeight);ctx.fill();
  ctx.fillStyle='#65778f';ctx.font='10px IBM Plex Sans';ctx.textAlign='center';ctx.fillText(item.label,x+barWidth/2,height-7);
  if(item.count){ctx.fillStyle='#fff';ctx.font='600 10px IBM Plex Sans';ctx.fillText(String(item.count),x+barWidth/2,y+14);}
 });
}
async function fetchAllResults(url){
 const results=[];
 let cursor=null;
 for(let page=0;page<1000;page++){
  const pageUrl=new URL(url,location.origin);
  pageUrl.searchParams.set('limit','250');
  if(cursor)pageUrl.searchParams.set('cursor',cursor);
  const data=await api(pageUrl.pathname+pageUrl.search);
  results.push(...(data.results||[]));
  if(!data.hasMore)return results;
  if(!data.nextCursor||data.nextCursor===cursor)throw new Error('Result history pagination returned an invalid cursor.');
  cursor=data.nextCursor;
 }
 throw new Error('Result history is too large to load safely. Narrow the examination filter and try again.');
}

async function init(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent('/analytics'));return;}
 const records=(await fetchAllResults('/api/results')).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
 const verified=records.filter(r=>r.historical_integrity==='verified');
 const metric=value=>value===null||value===undefined||value===''?null:(Number.isFinite(Number(value))?Number(value):null);
 const speeds=verified.map(r=>metric(r.net_wpm)).filter(value=>value!==null),accuracies=verified.map(r=>metric(r.accuracy)).filter(value=>value!==null);
 const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 const speedAverage=average(speeds),accuracyAverage=average(accuracies);
 $('#analytics-average-speed').textContent=speedAverage===null?'—':speedAverage.toFixed(1)+' WPM';
 $('#analytics-best-speed').textContent=speeds.length?Math.max(...speeds)+' WPM':'—';
 $('#analytics-average-accuracy').textContent=accuracyAverage===null?'—':accuracyAverage.toFixed(1)+'%';
 $('#speed-count').textContent=verified.length+' verified attempts';$('#accuracy-count').textContent=verified.length+' verified attempts';
 drawLine('speed-chart',verified.slice(-250).map(x=>metric(x.net_wpm)??0),'#2563eb','Net WPM');
 drawLine('accuracy-chart',verified.slice(-250).map(x=>metric(x.accuracy)??0),'#16845b','Accuracy');
 $('#speed-chart-note').textContent='Latest '+Math.min(verified.length,250)+' verified attempts shown; averages use all '+verified.length+' verified results.';
 $('#accuracy-chart-note').textContent='Latest '+Math.min(verified.length,250)+' verified attempts shown; missing metrics are excluded.';
 const now=new Date();now.setHours(0,0,0,0);
 const buckets=Array.from({length:6},(_,index)=>{
  const start=new Date(now);start.setDate(start.getDate()-(5-index)*7-6);
  const end=new Date(start);end.setDate(end.getDate()+7);
  return {start,end,count:0,label:start.toLocaleDateString('en-IN',{day:'2-digit',month:'short'})};
 });
 verified.forEach(result=>{
  const date=new Date(result.created_at);
  const bucket=buckets.find(x=>date>=x.start&&date<x.end);
  if(bucket)bucket.count++;
 });
 drawBars('weekly-chart',buckets);

 // The result-analysis endpoint reconstructs diagnostics from each saved
 // reference/transcript pair. Limit this to five recent linked attempts so
 // analytics remains lightweight and legacy rows remain safely excluded.
 const recentLinked=verified.slice().reverse()
  .filter(result=>Number(result.practice_session_id)>0)
  .slice(0,5);
 const grid=$('#error-analysis-grid');
 const count=$('#error-analysis-count');
 const note=$('#error-analysis-note');
 grid.replaceChildren();
 if(!recentLinked.length){
  count.textContent='No linked attempts';
  note.textContent='Complete a typing test to build an error-pattern analysis. Older results without a saved transcript are not included.';
  const empty=document.createElement('p');
  empty.className='student-muted';
  empty.textContent='No saved typing transcripts are available yet.';
  grid.append(empty);
  return;
 }
 const settled=await Promise.allSettled(recentLinked.map(async result=>{
  const payload=await api('/api/results/'+encodeURIComponent(result.id)+'/analysis');
  return payload.analysis;
 }));
 const totals={
  fullMistakes:0,halfMistakes:0,substitutions:0,omissions:0,extraWords:0,
  capitalizationErrors:0,punctuationErrors:0,spacingErrors:0,
  paragraphBreakErrors:0,tabErrors:0
 };
 let analysed=0;
 for(const item of settled){
  if(item.status!=='fulfilled'||!item.value)continue;
  const analysis=item.value,summary=analysis.summary||{},words=analysis.wordStats||{};
  for(const key of Object.keys(totals)){
   const value=key==='fullMistakes'||key==='halfMistakes'?summary[key]:words[key];
   totals[key]+=Number(value)||0;
  }
  analysed++;
 }
 count.textContent=analysed+' of '+recentLinked.length+' attempts analysed';
 note.textContent='Diagnostic totals from the '+analysed+' most recent saved attempts with a linked transcript. Full/half classifications help explain mistakes; official net speed and qualification continue to use each examination profile’s configured rules.';
 const labels=[
  ['Full mistakes',totals.fullMistakes],
  ['Half mistakes',totals.halfMistakes],
  ['Wrong-word substitutions',totals.substitutions],
  ['Omitted words',totals.omissions],
  ['Extra words',totals.extraWords],
  ['Capitalization differences',totals.capitalizationErrors],
  ['Punctuation differences',totals.punctuationErrors],
  ['Spacing errors',totals.spacingErrors],
  ['Paragraph-break errors',totals.paragraphBreakErrors],
  ['Tab errors',totals.tabErrors]
 ];
 labels.forEach(([label,value])=>{
  const card=document.createElement('article');card.className='student-card error-analysis-card';
  const title=document.createElement('span');title.className='error-analysis-label';title.textContent=label;
  const amount=document.createElement('strong');amount.textContent=Number(value).toLocaleString('en-IN');
  card.append(title,amount);grid.append(card);
 });
 if(!analysed){
  const empty=document.createElement('p');empty.className='student-muted';
  empty.textContent='Detailed error analysis is not available for these attempts.';
  grid.append(empty);
 }
}
init().catch(error=>{const notice=$('#student-notice');notice.hidden=false;notice.dataset.kind='error';notice.textContent=error.message;});

})();