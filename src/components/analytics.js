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
async function init(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent('/analytics'));return;}
 const [resultData,examData]=await Promise.all([api('/api/results?limit=250'),api('/api/exams')]);
 const records=(resultData.results||[]).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
 const speeds=records.map(r=>Number(r.net_wpm)).filter(Number.isFinite),accuracies=records.map(r=>Number(r.accuracy)).filter(Number.isFinite);
 const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 const speedAverage=average(speeds),accuracyAverage=average(accuracies);
 $('#analytics-average-speed').textContent=speedAverage===null?'—':speedAverage.toFixed(1)+' WPM';
 $('#analytics-best-speed').textContent=speeds.length?Math.max(...speeds)+' WPM':'—';
 $('#analytics-average-accuracy').textContent=accuracyAverage===null?'—':accuracyAverage.toFixed(1)+'%';
 $('#speed-count').textContent=records.length+' attempts';$('#accuracy-count').textContent=records.length+' attempts';
 drawLine('speed-chart',records.map(x=>Number(x.net_wpm)||0),'#2563eb','Net WPM');
 drawLine('accuracy-chart',records.map(x=>Number(x.accuracy)||0),'#16845b','Accuracy');
 $('#speed-chart-note').textContent=records.length+' saved result(s) included.';
 $('#accuracy-chart-note').textContent=records.length+' saved result(s) included.';
 const now=new Date();now.setHours(0,0,0,0);
 const buckets=Array.from({length:6},(_,index)=>{
  const start=new Date(now);start.setDate(start.getDate()-(5-index)*7-6);
  const end=new Date(start);end.setDate(end.getDate()+7);
  return {start,end,count:0,label:start.toLocaleDateString('en-IN',{day:'2-digit',month:'short'})};
 });
 records.forEach(result=>{
  const date=new Date(result.created_at);
  const bucket=buckets.find(x=>date>=x.start&&date<x.end);
  if(bucket)bucket.count++;
 });
 drawBars('weekly-chart',buckets);
}
init().catch(error=>{const notice=$('#student-notice');notice.hidden=false;notice.dataset.kind='error';notice.textContent=error.message;});
window.addEventListener('resize',()=>{if(window.__tszAnalyticsResize)clearTimeout(window.__tszAnalyticsResize);window.__tszAnalyticsResize=setTimeout(()=>init().catch(()=>{}),120);});
})();