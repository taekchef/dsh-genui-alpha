**印厂多用两天，就赶不上 3 月 15 日上午开幕。** 原计划 14 日刚好验收，没有缓冲。延期后，15 日还在布展，16 日才能验收。

```dsh-ui
<style>
#expo{font-variant-numeric:tabular-nums;line-height:1.4;--late:light-dark(#ad431c,#ffad83);--critical:light-dark(#245eb5,#90baff);--flex:light-dark(#778899,#9cacbd);--left:clamp(99px,29%,145px)}
#expo fieldset{display:flex;align-items:center;flex-wrap:wrap;gap:6px 13px;border:0;padding:0;margin:0 0 12px;min-width:0}
#expo label{display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-size:13px}
#expo input{margin:0;accent-color:var(--critical)}
#expo .line{display:grid;grid-template-columns:var(--left) 1fr;align-items:stretch;border-bottom:1px solid var(--line)}
#expo .name{padding:6px 3px 6px 0;font-size:13px;align-self:center}
#expo .name small{display:block;font-size:11px;color:var(--muted)}
#expo .axis{display:grid;grid-template-columns:repeat(16,1fr);text-align:center;align-items:center;font-size:clamp(10px,2.7vw,12px)}
#expo .axis b{color:var(--late)}
#expo .track{position:relative;background:linear-gradient(to right,transparent 87.5%,color-mix(in srgb,var(--late) 9%,transparent) 87.5%),linear-gradient(to right,var(--line) 1px,transparent 1px) 0 0 / 6.25% 100%}
#expo .track:after{content:"";position:absolute;inset:0 auto 0 87.5%;border-left:1.5px dashed var(--late)}
#expo .bar{position:absolute;top:50%;transform:translateY(-50%);height:15px;border-radius:3px;background:var(--critical)}
#expo .flexible{background:var(--flex)}
#expo .past{background:var(--late);border-radius:0 3px 3px 0}
#expo .outline{height:23px;border:1px dashed var(--muted);box-sizing:border-box;background:transparent}
#expo .key{display:flex;flex-wrap:wrap;align-items:center;gap:5px 13px;font-size:12px;margin:10px 0}
#expo .key span{display:inline-flex;align-items:center;gap:5px}
#expo i{display:inline-block;width:13px;height:9px;border-radius:2px;background:var(--critical)}
#expo .result{font-size:14px;margin:7px 0 10px;font-weight:600}
#expo .info{font-size:12px;margin:8px 0 0}
</style>
<div id="expo">
  <fieldset aria-label="印厂实际用时">
    <strong style="font-size:13px">印厂用时</strong>
    <label><input type="radio" name="days" value="4">4 天（原计划）</label>
    <label><input type="radio" name="days" value="5">5 天</label>
    <label><input type="radio" name="days" value="6" checked>6 天</label>
  </fieldset>
  <div class="result" aria-live="polite"></div>
  <div class="line"><div class="name"><strong>3 月</strong> · 日期</div><div class="axis"></div></div>
  <div id="schedule"></div>
  <div class="key">
    <span><i></i>不能拖</span>
    <span><i style="background:var(--flex)"></i>有余量</span>
    <span><i style="background:var(--late)"></i>超过 14 日</span>
    <span id="original"><i style="background:transparent;border:1px dashed var(--muted)"></i>原排期</span>
  </div>
  <p class="dim info">余量按原计划计算，表示单独推迟这一项最多还能晚几天。几项共用的余量不能相加。</p>
</div>
<script>
const root=document.getElementById('expo');
const phases=[
  ['选片','小韩',3,[],0],
  ['展厅确认','小邓',2,[],2],
  ['修图','小李',4,[0],0],
  ['排版','小周',3,[0,1],1],
  ['线上预告','小黄',2,[3],5],
  ['输出装裱','印厂',4,[2,3],0],
  ['布展','团队',2,[1,5],0],
  ['走场验收','团队',1,[4,6],0]
];
function schedule(days){
  const rows=[];
  phases.forEach(([name,owner,duration,deps,slack],i)=>{
    const start=1+Math.max(0,...deps.map(j=>rows[j].end));
    rows.push({name,owner,start,end:start+(i===5?days:duration)-1,slack});
  });
  return rows;
}
const base=schedule(4);
const range=(a,b)=>a===b?a+' 日':a+'–'+b+' 日';
const bar=(a,b,kind)=>'<div class="bar '+kind+'" style="left:calc('+((a-1)*6.25)+'% + 1px);width:calc('+((b-a+1)*6.25)+'% - 2px)"></div>';
root.querySelector('.axis').innerHTML=Array.from({length:16},(_,i)=>i<14?'<span>'+(i+1)+'</span>':'<b>'+(i+1)+'</b>').join('');
let days,rows;
function render(){
  days=Number(root.querySelector('input:checked').value);
  rows=schedule(days);
  const end=rows[7].end;
  const result=root.querySelector('.result');
  result.textContent='3 月 '+end+' 日验收 · '+(end>14?'超过准备期限 '+(end-14)+' 天，赶不上开幕':'能按时开幕，余量 0 天');
  result.style.color=end>14?'var(--late)':'var(--critical)';
  root.querySelector('#original').style.display=days===4?'none':'inline-flex';
  root.querySelector('#schedule').innerHTML=rows.map(({name,owner,start,end,slack},i)=>{
    const prior=base[i];
    let blocks=prior.start!==start||prior.end!==end?bar(prior.start,prior.end,'outline'):'';
    if(start<=14)blocks+=bar(start,Math.min(end,14),slack?'flexible':'');
    if(end>14)blocks+=bar(Math.max(15,start),end,'past');
    const detail=range(start,end)+' · '+(slack?'余 '+slack+' 天':'不能拖');
    return '<div class="line"><div class="name">'+name+' · '+owner+'<small>'+detail+'</small></div><div class="track" aria-hidden="true">'+blocks+'</div></div>';
  }).join('');
}
root.addEventListener('change',render);
render();
ui.context(()=>({印厂用时天数:days,装裱完成日:'3 月 '+rows[5].end+' 日',布展:range(rows[6].start,rows[6].end),验收日:'3 月 '+rows[7].end+' 日'}));
</script>
```

最该盯住的是 **选片 → 修图 → 输出装裱 → 布展 → 走场验收**。这五项中任何一项多用一天，都会错过开幕。

建议先和印厂确认能否保证 **3 月 11 日前完成装裱（含当天）**。如果印厂确定要用 6 天，最迟就得 6 日开印，修图和排版都要在 5 日前做完。按目前给定的工期，单靠调整顺序做不到。
