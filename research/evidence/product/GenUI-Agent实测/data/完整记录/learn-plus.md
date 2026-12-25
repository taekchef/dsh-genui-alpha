把题目按每 10 道分成一摞。容易题，A 能答对 9 道，B 答对 8 道。困难题，A 能答对 3 道，B 答对 2 道。**同样难度下，A 每摞都多答对 1 道。**

可你看两人各自拿到了多少摞容易题。试着把下面的滑块往左拖，保持答题水平不变，只换 B 的题。

```dsh-ui
<style>
#mix{--easy:light-dark(#087e70,#5ed4b9);--hard:light-dark(#5354b6,#ada9ff);color-scheme:light dark;font-variant-numeric:tabular-nums}
#mix .key,#mix .head,#mix .controls{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
#mix .key{font-size:13px;gap:14px}
#mix .easy{color:var(--easy)}
#mix .hard{color:var(--hard)}
#mix .head{margin:16px 0 6px}
#mix .head b{font-size:18px}
#mix .head .count{font-size:13px}
#mix .score{margin-left:auto;white-space:nowrap;font-size:13px}
#mix .score strong{font-size:20px;margin-left:5px}
#mix .columns{display:grid;grid-template-columns:repeat(11,1fr);gap:clamp(3px,1vw,8px)}
#mix .column{display:grid;grid-template-rows:repeat(10,clamp(5px,1.2vw,9px));gap:2px}
#mix .column i{border-radius:2px;background:currentColor}
#mix .column .miss{opacity:.14}
#mix .controls{margin-top:20px}
#mix input{width:100%;margin:10px 0 3px;accent-color:var(--easy);cursor:pointer}
#mix .ends{display:flex;justify-content:space-between;font-size:12px}
#mix .result{margin-top:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#mix .result button{margin-left:auto}
</style>
<section id="mix">
  <div class="key"><b class="easy">■ 容易题</b><b class="hard">■ 困难题</b><span class="dim">每列 10 道，深色格为答对</span></div>
  <div id="personA"></div>
  <div id="personB"></div>
  <div class="controls"><label for="easyB"><b>B 的容易题数量</b></label><span class="push dim">总题数保持 110 道</span></div>
  <input id="easyB" type="range" min="10" max="100" step="10" value="100">
  <div class="ends dim"><span>10 道 · 和 A 一样</span><span>100 道 · 原题量</span></div>
  <div class="soft result"><strong id="outcome" aria-live="polite"></strong><button id="toggle" type="button">让 B 和 A 做一样的题</button></div>
</section>
<script>
(() => {
  const root=document.getElementById('mix');
  const get=id=>root.querySelector('#'+id);
  const slider=get('easyB');
  const easy=ui.data['容易题'], hard=ui.data['困难题'];
  const perTen=([n,d])=>Math.round(10*n/d);
  const total=easy.A[1]+hard.A[1];
  function draw(name,e){
    const h=total-e;
    const rateE=perTen(easy[name]), rateH=perTen(hard[name]);
    const score=(e*rateE+h*rateH)/10;
    const columns=Array.from({length:total/10},(_,i)=>{
      const isEasy=i<e/10, right=isEasy?rateE:rateH;
      return '<div class="column '+(isEasy?'easy':'hard')+'">'+Array.from({length:10},(_,j)=>'<i class="'+(j<10-right?'miss':'')+'"></i>').join('')+'</div>';
    }).join('');
    get('person'+name).innerHTML='<div class="head"><b>'+name+'</b><span class="count easy">易 '+e+'</span><span class="count hard">难 '+h+'</span><span class="score">'+score+' / '+total+' <strong>'+(100*score/total).toFixed(1)+'%</strong></span></div><div class="columns" aria-hidden="true">'+columns+'</div>';
    return score;
  }
  const a=draw('A',easy.A[1]);
  let b;
  function update(){
    const e=Number(slider.value);
    b=draw('B',e);
    slider.setAttribute('aria-valuetext','容易题 '+e+' 道，困难题 '+(total-e)+' 道');
    get('outcome').textContent=(e===easy.B[1]?'原题量下，':'按原成功率推算，')+(a===b?'两人打平':(a>b?'A':'B')+' 多答对 '+Math.abs(a-b)+' 道');
    get('toggle').textContent=e===easy.A[1]?'恢复原题量':'让 B 和 A 做一样的题';
  }
  slider.addEventListener('input',update);
  get('toggle').onclick=()=>{
    slider.value=Number(slider.value)===easy.A[1]?easy.B[1]:easy.A[1];
    update();
  };
  update();
  ui.context(()=>({B容易题数:Number(slider.value),B困难题数:total-Number(slider.value),A答对:a,B答对:b}));
})();
</script>
```

B 每多拿一摞容易题、少拿一摞困难题，就能多答对 **8 − 2 = 6 道**。原来 B 比 A 多拿了 9 摞容易题，光靠题目分配就多对了 54 道。扣掉 A 在同样题量分配下领先的 11 道，B 还领先 **43 道**。

这就是**辛普森悖论**。合起来算成功率时，每类题占的比重也算进去了。想比较两人的答题水平，就让两人的难易题比例相同。
