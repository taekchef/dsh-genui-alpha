原计划刚好赶上。**印厂多用两天就会错过开幕**，3 月 15 日上午团队还在布展，16 日才能验收。

```dsh-ui
<style>
#showplan{--blue:light-dark(#206298,#8ec5fa);--late:light-dark(#ae491c,#ffad7b);--shade:color-mix(in srgb,var(--late) 9%,transparent);font-size:13px;line-height:1.45;container-type:inline-size;font-variant-numeric:tabular-nums}
#showplan .toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
#showplan .choices{display:inline-flex;gap:3px;background:var(--mild);padding:3px;border-radius:10px}
#showplan button{font-size:13px;border:0;background:transparent;padding:5px 10px;border-radius:7px;color:inherit;cursor:pointer}
#showplan button[aria-pressed=true]{background:var(--blue);color:light-dark(white,#102b44)}
#showplan .result{margin-left:auto;font-weight:650}
#showplan .chartrow{display:grid;grid-template-columns:118px minmax(0,1fr) 58px;align-items:stretch;border-bottom:1px solid var(--line)}
#showplan .name{padding:6px 0;align-self:center}
#showplan small{display:block;font-size:11px;color:var(--muted)}
#showplan .who{font-size:12px;margin-left:6px;color:var(--muted)}
#showplan .spare{align-self:center;text-align:right;font-size:12px}
#showplan .axis,#showplan .track{position:relative;display:grid;grid-template-columns:repeat(16,minmax(0,1fr));align-items:center;background:linear-gradient(to right,transparent 87.5%,var(--shade) 87.5%)}
#showplan .axis{font-size:11px;text-align:center;color:var(--muted)}
#showplan .axis span:nth-child(15){color:var(--late);font-weight:750}
#showplan .track{background-image:linear-gradient(to right,var(--line) 1px,transparent 1px),linear-gradient(to right,transparent 87.5%,var(--shade) 87.5%);background-size:6.25% 100%,100% 100%}
#showplan .axis:after,#showplan .track:after{content:"";position:absolute;inset:0 auto 0 87.5%;border-left:1.5px dashed var(--late);z-index:2}
#showplan .bar{grid-row:1;border-radius:3px;height:14px;background:var(--blue);margin-inline:1px}
#showplan .movable{background:color-mix(in srgb,var(--blue) 48%,var(--paper))}
#showplan .bar.shift{background:var(--late);transform:translateY(4px)}
#showplan .bar.old{height:3px;transform:translateY(-9px)}
#showplan .head{font-size:12px;color:var(--muted);min-height:28px;align-items:stretch}
#showplan .head>span{align-self:center}
#showplan .legend{display:flex;flex-wrap:wrap;gap:5px 16px;font-size:12px;margin:10px 0 7px}
#showplan .legend span{display:inline-flex;align-items:center;gap:5px}
#showplan i{display:inline-block;width:17px;height:3px;background:var(--blue);border-radius:2px}
#showplan i.new{height:9px;background:var(--late)}
#showplan i.cut{height:13px;width:6px;border-left:1.5px dashed var(--late);background:var(--shade)}
#showplan .note{font-size:12px;color:var(--muted);margin-top:6px}
@container(max-width:460px){
 #showplan .chartrow{grid-template-columns:91px minmax(0,1fr) 43px}
 #showplan .name{font-size:12px}
 #showplan .who{font-size:11px;margin-left:3px}
 #showplan .axis{font-size:10px}
 #showplan .spare,#showplan .head{font-size:11px}
 #showplan .result{margin-left:0;flex-basis:100%}
}
@container(max-width:365px){#showplan .axis span:nth-child(even){visibility:hidden}}
</style>
<section id="showplan" aria-label="3 月摄影展甘特图">
 <div class="toolbar"><b>印厂用时</b><div class="choices" role="group" aria-label="印厂输出装裱总天数"><button data-days="4">4 天 · 原计划</button><button data-days="5">5 天</button><button data-days="6" aria-pressed="true">6 天</button></div><span class="result" aria-live="polite"></span></div>
 <div class="chartrow head"><span>3 月 · 任务</span><div class="axis"></div><span class="spare">可推迟</span></div>
 <div class="rows"></div>
 <div class="legend"><span class="ref"><i></i>原计划</span><span class="ref"><i class="new"></i>受延误影响</span><span><i class="cut"></i>15 日上午开幕</span></div>
 <div class="note">前五项环环相扣，原计划里一天都不能拖。右列按原计划单独推迟一项计算，各项余量不能相加。</div>
</section>
<script>
(()=>{
 const root=document.getElementById('showplan');
 const tasks=[
  ['选片','小韩',[]],['确认展厅','小邓',[]],['修图','小李',[0]],['排版','小周',[0,1]],
  ['输出装裱','印厂',[2,3]],['线上预告','小黄',[3]],['布展','团队',[4,1]],['走场验收','团队',[6,5]]
 ];
 const durations=ui.data.notes.map(s=>Number(s.match(/(\d+)\s*天/)[1]));
 function schedule(days){
  const plan=[];
  tasks.forEach(([name,who,deps],i)=>{
   const start=1+Math.max(0,...deps.map(k=>plan[k].end));
   const end=start+(i===4?days:durations[i])-1;
   plan.push({name,who,start,end});
  });
  return plan;
 }
 const original=schedule(4);
 for(let i=tasks.length-1;i>=0;i--){
  const next=tasks.flatMap((t,k)=>t[2].includes(i)?[original[k].latest-1]:[]);
  original[i].latest=Math.min(14,...next)-durations[i]+1;
 }
 root.querySelector('.axis').innerHTML=Array.from({length:16},(_,i)=>'<span>'+(i+1)+'</span>').join('');
 let chosen;
 function draw(days){
  chosen=days;
  const plan=schedule(days), end=plan[7].end;
  root.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.days===days)));
  const result=root.querySelector('.result');
  result.textContent=end+' 日验收 · '+(end>14?'超期 '+(end-14)+' 天':'刚好按期');
  result.style.color=end>14?'var(--late)':'var(--blue)';
  root.querySelectorAll('.ref').forEach(el=>el.style.display=days===4?'none':'inline-flex');
  const bar=(t,cls)=>'<div class="bar '+cls+'" style="grid-column:'+t.start+' / '+(t.end+1)+'"></div>';
  root.querySelector('.rows').innerHTML=[0,2,4,6,7,1,3,5].map(i=>{
   const t=plan[i],base=original[i],slack=base.latest-base.start;
   const shift=t.start!==base.start||t.end!==base.end;
   const date=t.start+(t.start===t.end?'':'–'+t.end)+' 日';
   const bars=shift?bar(base,'old')+bar(t,'shift'):bar(t,slack?'movable':'');
   return '<div class="chartrow"><div class="name"><b>'+t.name+'</b><span class="who">'+t.who+'</span><small>'+date+'</small></div><div class="track" aria-hidden="true">'+bars+'</div><div class="spare">'+(slack?slack+' 天':'<b>0 天</b>')+'</div></div>';
  }).join('');
 }
 root.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>draw(+b.dataset.days)));
 draw(6);
 ui.context(()=>({印厂用时天数:chosen,三月验收日:schedule(chosen)[7].end}));
})();
</script>
```

最值得先跟印厂敲定的是 **3 月 11 日结束前交齐装裱成品**，给 12–13 日布展、14 日验收留足时间。若印厂必须用满 6 天，最晚 6 日就得开印。这意味着修图要提前 2 天、排版要提前 1 天，**两项都得在 5 日完成**。提前发预告帮不上这条进度线。
