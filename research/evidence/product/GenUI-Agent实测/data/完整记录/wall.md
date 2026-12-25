先试试把最高的《山》放在中间。下图按实际尺寸等比例绘制，换顺序或调整间距，图下的钉位会跟着更新。

```dsh-ui
<style>
#hang{display:grid;gap:12px;font-variant-numeric:tabular-nums}
#hang svg{display:block;width:100%;height:auto;border-radius:var(--radius,10px)}
#hang .lineup{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
#hang .lineup button{font-size:14px;letter-spacing:.08em;padding:8px 2px;white-space:nowrap}
#hang .lineup button[aria-pressed=true]{color:var(--accent);background:var(--mild);border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
#hang .bar{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
#hang .bar label{display:inline-flex;align-items:center;gap:5px}
#hang input[type=range]{flex:1;min-width:72px;width:0;margin:0;accent-color:var(--accent)}
#hang input[type=number]{width:4.7em;text-align:right;padding:6px;box-sizing:border-box}
#hang input[type=checkbox]{margin:0;accent-color:var(--accent)}
#hang table{width:100%;border-collapse:collapse;font-size:14px}
#hang th,#hang td{text-align:right;padding:7px 3px;border-bottom:1px solid var(--line)}
#hang th:first-child,#hang td:first-child{text-align:left}
#hang th{font-weight:500;color:var(--muted)}
#hang .hint{font-size:13px;line-height:1.55}
#hang .bar strong{font-size:14px}
#hang button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>
<div id="hang">
  <div class="bar"><strong id="span"></strong><label class="push hint"><input type="checkbox" id="marks">在画上标出钉位</label></div>
  <svg viewBox="0 0 360 266" role="img" aria-labelledby="sceneTitle">
    <title id="sceneTitle"></title>
    <defs>
      <linearGradient id="plaster" x2=".9" y2=".55"><stop stop-color="#faf7f0"/><stop offset="1" stop-color="#e8e2d8"/></linearGradient>
      <linearGradient id="cloth" x2=".08" y2="1"><stop stop-color="#b9b4a7"/><stop offset="1" stop-color="#969284"/></linearGradient>
      <linearGradient id="seat" x2="0" y2="1"><stop stop-color="#cdc8ba"/><stop offset="1" stop-color="#aea99d"/></linearGradient>
      <linearGradient id="evening" x2="0" y2="1"><stop stop-color="#89a9bf"/><stop offset="1" stop-color="#f4b085"/></linearGradient>
      <linearGradient id="water" x2="0" y2="1"><stop stop-color="#427692"/><stop offset="1" stop-color="#173e57"/></linearGradient>
      <linearGradient id="sky" x2=".35" y2="1"><stop stop-color="#111932"/><stop offset="1" stop-color="#40536b"/></linearGradient>
      <filter id="drop" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="1.2" dy="2.6" stdDeviation="2" flood-color="#3b2b15" flood-opacity=".24"/></filter>
      <symbol id="art0" viewBox="0 0 70 50">
        <path fill="url(#evening)" d="M0 0h70v28H0z"/><circle cx="43" cy="23" r="7" fill="#fff0bd"/>
        <path fill="url(#water)" d="M0 27h70v23H0z"/>
        <path d="M34 28h17m-13 2h10m-14 2h12m-6 2h11m-14 3h8m-5 3h8m-14 3h10" fill="none" stroke="#ffd7a4" stroke-width="1.1"/>
        <path d="M0 31l19 1 6-1m-21 6 21-1 6 1m22 5 17-2M0 45l12-1 21 2m18-13 19-1" fill="none" stroke="#81a5b8" stroke-width="1.1"/>
      </symbol>
      <symbol id="art1" viewBox="0 0 45 65">
        <path fill="#d7d9c9" d="M0 0h45v65H0z"/>
        <path fill="#829c8c" d="M0 30 9 23 14 25 25 12 31 22 35 19 45 26V65H0Z"/>
        <path fill="#496e5e" d="M0 21 8 28 12 27 24 39 37 31 45 23V65H0Z"/>
        <path fill="#204e40" d="M0 50 12 41 19 43 31 32 35 33 45 28V65H0Z"/>
        <path fill="#10342c" d="m0 38 11 7 7 2 9 6 18 4v8H0Z"/>
      </symbol>
      <symbol id="art2" viewBox="0 0 50 50">
        <path fill="url(#sky)" d="M0 0h50v50H0z"/><circle cx="29" cy="19" r="8.5" fill="#fff1cc"/>
        <path d="M8 15h1m6 9h1M40 9h1M17 8h1M8 31h1m29-2h1M12 20h.6M31 6h.8" stroke="#f9ead1" stroke-width="1.2"/>
        <path d="M0 34Q10 32 21 39T50 34V50H0Z" fill="#1b2a42"/><path d="M0 46 15 42 28 43 50 37V50H0Z" fill="#101a2c"/>
      </symbol>
    </defs>
    <path fill="url(#plaster)" d="M0 0h360v260H0z"/>
    <path d="M0 253h360v7H0z" fill="#f6f3eb"/><path d="M0 260h360v6H0z" fill="#cab9a4"/>
    <ellipse cx="180" cy="260" rx="116" ry="3" fill="#624f36" opacity=".12"/>
    <g fill="#534638"><path d="M79 246h8l-2 14h-5zm194 0h8l-1 14h-5z"/></g>
    <g filter="url(#drop)">
      <rect x="73" y="172" width="214" height="78" rx="7" fill="url(#cloth)"/>
      <g stroke="#938f83" stroke-width=".5" fill="url(#seat)">
        <rect x="85" y="173" width="94.5" height="49" rx="5"/>
        <rect x="180.5" y="173" width="94.5" height="49" rx="5"/>
        <rect x="85" y="219" width="94.5" height="17" rx="4"/>
        <rect x="180.5" y="219" width="94.5" height="17" rx="4"/>
      </g>
      <g fill="url(#cloth)" stroke="#948f82" stroke-width=".6">
        <rect x="70" y="200" width="17" height="51" rx="5"/><rect x="273" y="200" width="17" height="51" rx="5"/>
      </g>
      <path d="M87 237h186" stroke="#827e71" opacity=".7"/>
      <path d="M91 187q17 6 31 4-6 12-4 28-15-5-29-2 5-15 2-30Z" fill="#e7decc"/>
      <path d="M239 193q16 1 29-6-2 15 3 30-16-2-29 2 2-12-3-26Z" fill="#797f6c"/>
    </g>
    <g id="paintings"></g>
    <g id="nails"></g>
  </svg>
  <div class="bar">
    <label for="space">画间距</label>
    <input id="space" type="range" min="0" step="0.5">
    <label><input id="exact" type="number" min="0" step="any" aria-label="画框之间的净间距">cm</label>
  </div>
  <div class="bar"><strong>从左到右</strong><span class="dim push hint">三幅画的中心均离地 155 cm</span></div>
  <div class="lineup" role="group" aria-label="选择画的排列顺序"></div>
  <div>
    <table aria-label="钉子位置，单位厘米">
      <thead><tr><th>钉位（cm）</th><th>距墙左边</th><th>离地高度</th></tr></thead>
      <tbody aria-live="polite" id="points"></tbody>
    </table>
  </div>
  <div class="hint dim">打钉时，先从墙左边向右量，再从地面向上量。两条线的交点就是钉位，已扣除挂点距画框上沿的 5 cm。</div>
</div>
<script>
(()=>{
  const frames=ui.data.frames, $=id=>document.getElementById(id);
  const total=frames.reduce((sum,f)=>sum+f.width,0), max=(360-total)/2;
  const range=$('space'), exact=$('exact'), marks=$('marks');
  let order=[0,1,2], gap=12, positions=[];
  const fmt=n=>String(+n.toFixed(4));
  range.max=exact.max=max;
  range.value=exact.value=gap;
  const lineup=document.querySelector('#hang .lineup');
  for(const p of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
    const b=document.createElement('button');
    b.type='button';
    b.textContent=p.map(i=>frames[i].name).join(' · ');
    b.dataset.seq=p.join('');
    b.onclick=()=>{order=p;draw()};
    lineup.append(b);
  }
  function draw(){
    const span=total+2*gap;
    let left=(360-span)/2, art='', pins='', rows='';
    positions=[];
    $('span').textContent='画组宽 '+fmt(span)+' cm · 沙发宽 220 cm';
    $('sceneTitle').textContent='360 × 260 厘米的墙面，沙发居中，上方从左至右为'+order.map(i=>frames[i].name).join('、')+'，画间距 '+fmt(gap)+' 厘米';
    for(const b of lineup.children)b.setAttribute('aria-pressed',String(b.dataset.seq===order.join('')));
    order.forEach((index,k)=>{
      const {name,width:w,height:h}=frames[index];
      const x=left+w/2,y=155+h/2-5,top=260-155-h/2;
      positions.push({name,fromLeftCm:+fmt(x),fromFloorCm:+fmt(y)});
      art+='<g transform="translate('+left+' '+top+')" filter="url(#drop)"><rect width="'+w+'" height="'+h+'" fill="#493c2e"/><use href="#art'+index+'" width="'+w+'" height="'+h+'"/><rect x=".8" y=".8" width="'+(w-1.6)+'" height="'+(h-1.6)+'" stroke="#473a2b" stroke-width="1.6" fill="none"/></g>';
      if(marks.checked){
        pins+='<g transform="translate('+x+' '+(260-y)+')"><circle r="4.2" fill="white" stroke="#3c2b22" stroke-width=".7"/><path d="M-3 0h6M0-3v6" stroke="#b1321b" stroke-width="1.4"/></g>';
      }
      rows+='<tr><td>'+['左','中','右'][k]+' · '+name+'</td><td>'+fmt(x)+'</td><td>'+fmt(y)+'</td></tr>';
      left+=w+gap;
    });
    $('paintings').innerHTML=art;
    $('nails').innerHTML=pins;
    $('points').innerHTML=rows;
  }
  range.oninput=()=>{gap=range.valueAsNumber;exact.value=gap;draw()};
  exact.oninput=()=>{
    if(exact.value!=='' && exact.validity.valid){
      gap=exact.valueAsNumber;range.value=gap;draw();
    }
  };
  exact.onchange=()=>{
    if(Number.isFinite(exact.valueAsNumber))gap=Math.max(0,Math.min(max,exact.valueAsNumber));
    range.value=exact.value=gap;draw();
  };
  exact.onblur=()=>{exact.value=gap};
  marks.onchange=draw;
  draw();
  ui.context(()=>({gapCm:gap,leftToRight:positions}));
})();
</script>
```
