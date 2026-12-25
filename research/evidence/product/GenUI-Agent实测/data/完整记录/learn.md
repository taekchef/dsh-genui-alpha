按原表的成功率，**每 10 道容易题，A 比 B 多答对 1 道。每 10 道难题，A 也多答对 1 道。** 可两人各做了 110 道题，A 的 100 道是难题，B 的 100 道却是容易题。

```dsh-ui
<style>
#mix {font-variant-numeric:tabular-nums;display:grid;gap:16px}
#mix .blocks {display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:clamp(2px, .8vw, 6px);margin-top:6px}
#mix .block {display:grid;justify-items:center;gap:3px;font-size:12px}
#mix .block b {font-size:15px}
#mix .meter {width:100%;height:50px;display:flex;align-items:end;background:color-mix(in srgb,currentColor 8%,transparent);border-radius:3px;overflow:hidden}
#mix .meter i {display:block;width:100%;height:var(--h);background:var(--tone);transition:height .18s ease}
#mix .easy {--tone:light-dark(#14826c,#52caae)}
#mix .hard {--tone:light-dark(#7763bc,#ac99f1)}
#mix .summary {display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:14px}
#mix .summary strong {font-size:18px}
#mix .score {margin-left:auto}
#mix input {width:100%;box-sizing:border-box;margin:10px 0;accent-color:var(--accent)}
#mix .actions {display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap}
#mix .hint {font-size:13px;line-height:1.5}
@media(prefers-reduced-motion:reduce){#mix .meter i{transition:none}}
</style>
<section id="mix">
  <div class="dim hint">每列代表 10 道题，数字和柱高表示按各自原成功率折算的答对数。</div>
  <div id="plotA"></div>
  <div id="plotB"></div>
  <div class="soft">
    <label for="easyCount"><b>给 A 换题</b>　<output id="number" for="easyCount"></output></label>
    <input id="easyCount" type="range" step="10" aria-describedby="assume">
    <div class="actions"><button id="original">恢复原表</button><button class="primary" id="same">换成和 B 一样的比例</button></div>
    <div id="assume" class="hint dim" style="margin-top:10px"></div>
  </div>
  <div id="result" aria-live="polite"></div>
</section>
<script>
(()=>{
  const $=id=>document.getElementById(id), data=ui.data;
  const easy=data['容易题'], hard=data['困难题'];
  const start=easy.A[1], target=easy.B[1], total=start+hard.A[1];
  const perTen=(group,person)=>Math.round(10*group[person][0]/group[person][1]);
  const slider=$('easyCount');
  slider.min=start; slider.max=target; slider.value=start;
  const aEasy=perTen(easy,'A'), aHard=perTen(hard,'A');
  $('assume').textContent='假设两人的分组成功率保持不变，B 的题目不动。A 每把 10 道难题换成容易题，就多答对 '+aEasy+' − '+aHard+' = '+(aEasy-aHard)+' 道。';
  function plot(person,count){
    const root=$('plot'+person), e=perTen(easy,person), h=perTen(hard,person);
    const score=(count*e+(total-count)*h)/10;
    if(!root.children.length){
      root.innerHTML='<div class="summary"><strong>'+person+'</strong><span class="dim"></span><span class="score"></span><strong></strong></div><div class="blocks" aria-hidden="true"></div>';
      for(let i=0;i<total/10;i++){
        const cell=document.createElement('div');
        cell.innerHTML='<b></b><div class="meter"><i></i></div><span></span>';
        root.lastElementChild.append(cell);
      }
    }
    const head=root.firstElementChild.children;
    head[1].textContent=count+' 易 · '+(total-count)+' 难';
    head[2].textContent=score+' / '+total;
    head[3].textContent=(100*score/total).toFixed(1)+'%';
    Array.from(root.lastElementChild.children).forEach((cell,i)=>{
      const isEasy=i<count/10, n=isEasy?e:h;
      cell.className='block '+(isEasy?'easy':'hard');
      cell.firstElementChild.textContent=n;
      cell.style.setProperty('--h',n*10+'%');
      cell.lastElementChild.textContent=isEasy?'易':'难';
    });
    return score;
  }
  const b=plot('B',target);
  function update(){
    const count=Number(slider.value), a=plot('A',count), diff=a-b;
    $('number').textContent=count+' 道容易题，'+(total-count)+' 道难题';
    slider.setAttribute('aria-valuetext',$('number').textContent);
    const lead=diff===0?'两人答对数相同':(diff>0?'A':'B')+' 多答对 '+Math.abs(diff)+' 道';
    const why=count===target?'题目难易比例相同了，A 每 10 题多对 1 道的优势，累积起来刚好是 11 道。':count===start?'看两排柱子，A 只有一列能拿到 9 分，B 却有十列能拿到 8 分。':diff<0?'A 仍然做了更多难题，分组里的优势还不够抵消这个差距。':'A 的难题减少了，分组里的优势已经足以让总分反超。';
    $('result').innerHTML='<b>'+lead+'。</b>'+why;
  }
  slider.addEventListener('input',update);
  $('original').onclick=()=>{slider.value=start;update()};
  $('same').onclick=()=>{slider.value=target;update()};
  update();
  ui.context(()=>({A容易题数:Number(slider.value),B容易题数:target,每人总题数:total,情景:Number(slider.value)===start?'原表':'保持分组成功率换题'}));
})();
</script>
```

这种反转叫**辛普森悖论**。合并时，哪类题做得多，哪类题的成功率对总成绩影响就更大。所以 A 的总成功率被拉向难题的 30%，B 的则被拉向容易题的 80%。
