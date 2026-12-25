点 **⇄** 交换相邻两幅画，拖动滑块调整两处间距。选好后打开「显示钉位」，就能对着下方的尺寸在墙上做标记。

```dsh-ui
<style>
#wall-demo{display:grid;gap:12px;font-variant-numeric:tabular-nums}
#wall-demo .bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
#wall-demo .view{width:100%;display:block;border-radius:var(--radius,10px);overflow:hidden}
#wall-demo .order{display:grid;grid-template-columns:1fr auto 1fr auto 1fr;align-items:center;text-align:center;gap:4px}
#wall-demo .order button{font-size:20px;line-height:1;min-width:44px;min-height:36px}
#wall-demo .artname{display:flex;align-items:center;justify-content:center;gap:7px;font-weight:600}
#wall-demo .artname i{width:12px;height:12px;border-radius:3px;box-shadow:inset 0 0 0 1px #8884}
#wall-demo .spacing{display:flex;align-items:center;gap:12px}
#wall-demo input[type=range]{width:0;flex:1;min-width:65px;accent-color:var(--accent)}
#wall-demo input[type=number]{box-sizing:border-box;width:5em;text-align:right;font:inherit;padding:6px 4px}
#wall-demo input[type=checkbox]{accent-color:var(--accent)}
#wall-demo label{display:flex;align-items:center;gap:5px}
#wall-demo table{width:100%;table-layout:fixed;border-collapse:collapse;margin:0}
#wall-demo th,#wall-demo td{text-align:center;padding:8px 2px;border-bottom:1px solid var(--line)}
#wall-demo th:first-child{width:29%;text-align:left;font-weight:500}
#wall-demo td{font-weight:600}
#wall-demo small{font-size:12px}
</style>
<section id="wall-demo">
  <div class="bar">
    <div><strong id="span"></strong> <small class="dim" id="ratio"></small></div>
    <label><input type="checkbox" id="marks">显示钉位</label>
  </div>
  <svg class="view" viewBox="0 0 360 260" role="img" aria-label="三幅画与沙发的等比例正视图" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="plaster" x2=".9" y2="1"><stop stop-color="#f9f5eb"/><stop offset="1" stop-color="#dfd7c9"/></linearGradient>
      <linearGradient id="seaSky" x2="0" y2="1"><stop stop-color="#6889a6"/><stop offset=".55" stop-color="#f2c098"/><stop offset=".57" stop-color="#628faa"/><stop offset="1" stop-color="#204b65"/></linearGradient>
      <linearGradient id="night" x2=".2" y2="1"><stop stop-color="#101a38"/><stop offset="1" stop-color="#526983"/></linearGradient>
      <linearGradient id="linen" x2="0" y2="1"><stop stop-color="#b7bdac"/><stop offset="1" stop-color="#919888"/></linearGradient>
      <linearGradient id="pad" x2="0" y2="1"><stop stop-color="#d2d5c3"/><stop offset="1" stop-color="#a1aa99"/></linearGradient>
      <filter id="shade" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx=".6" dy="2" stdDeviation="1.6" flood-color="#46311c" flood-opacity=".23"/></filter>
      <symbol id="sea" viewBox="0 0 60 40" preserveAspectRatio="none">
        <rect width="60" height="40" fill="url(#seaSky)"/>
        <circle cx="38" cy="16" r="5.4" fill="#fff1be"/>
        <path d="M0 21L12 18 19 20 26 22H0Z" fill="#586d7d"/>
        <path d="M0 25Q12 23 22 25T50 25L60 24M3 30L20 29M41 33L60 32M0 37L27 35" fill="none" stroke="#bdd0ce" stroke-width=".7"/>
        <path d="M34 23h8m-10 2h12m-9 2h6m-9 3h10m-8 3h4" stroke="#fbd4a2" stroke-width=".8"/>
      </symbol>
      <symbol id="ridge" viewBox="0 0 35 55" preserveAspectRatio="none">
        <rect width="35" height="55" fill="#d9decd"/>
        <path d="M0 25L9 15 14 20 23 8 35 21V55H0" fill="#95aa99"/>
        <path d="M0 15L8 22 13 24 22 35 35 24V55H0" fill="#577d70"/>
        <path d="M0 43L10 34 15 33 28 20 35 14V55H0" fill="#214e43"/>
        <path d="M0 29L7 36 15 40 20 45 35 51V55H0" fill="#10372f"/>
      </symbol>
      <symbol id="moon" viewBox="0 0 40 40" preserveAspectRatio="none">
        <rect width="40" height="40" fill="url(#night)"/>
        <circle cx="25" cy="14" r="8.3" fill="#ffedba" opacity=".08"/>
        <circle cx="25" cy="14" r="6" fill="#fff2cf"/>
        <path d="M5 7h1m6 7h1m2-10h1m17 2h1M8 23h1m23 1h1m-15-3h1" stroke="#ffefcd" stroke-width=".9"/>
        <path d="M0 27Q10 22 23 31T40 30V40H0" fill="#2b435a"/>
        <path d="M0 37Q10 33 17 34T40 25V40H0" fill="#14283d"/>
      </symbol>
    </defs>
    <rect width="360" height="260" fill="url(#plaster)"/>
    <path d="M0 0H360V260H0Z" fill="none" stroke="#827462" stroke-opacity=".32"/>
    <path d="M0 253H360" stroke="#c9c0b2"/>
    <path d="M0 254H360" stroke="#fffcf4"/>
    <g id="pictures"></g>
    <ellipse cx="180" cy="257" rx="114" ry="3" fill="#534938" opacity=".13"/>
    <g fill="#67503d"><path d="M80 244h8l-2 16h-5zM272 244h8l-1 16h-5z"/></g>
    <g filter="url(#shade)">
      <rect x="76" y="172" width="208" height="73" rx="8" fill="url(#linen)"/>
      <rect x="82" y="172" width="97.5" height="52" rx="7" fill="url(#pad)"/>
      <rect x="180.5" y="172" width="97.5" height="52" rx="7" fill="url(#pad)"/>
      <rect x="70" y="222" width="220" height="26" rx="5" fill="url(#linen)"/>
      <rect x="85" y="216" width="94.5" height="17" rx="4" fill="url(#pad)"/>
      <rect x="180.5" y="216" width="94.5" height="17" rx="4" fill="url(#pad)"/>
      <rect x="70" y="200" width="17" height="47" rx="5" fill="url(#linen)"/>
      <rect x="273" y="200" width="17" height="47" rx="5" fill="url(#linen)"/>
      <rect x="88" y="184" width="33" height="33" rx="6" transform="rotate(-10 104 200)" fill="#eee2cb"/>
      <rect x="239" y="185" width="31" height="31" rx="6" transform="rotate(10 254 200)" fill="#748b80"/>
    </g>
    <g id="pins"></g>
  </svg>
  <div class="order">
    <span class="artname"></span><button id="swapL" aria-label="交换左画和中画">⇄</button>
    <span class="artname"></span><button id="swapR" aria-label="交换中画和右画">⇄</button>
    <span class="artname"></span>
  </div>
  <div class="spacing">
    <label for="gap">画框净间距</label>
    <input id="gap" type="range" min="0" step="0.5" value="12">
    <label><input type="number" id="exact" aria-label="净间距，厘米" min="0" step="0.5" value="12">cm</label>
  </div>
  <div class="bar"><strong>钉位尺寸（cm）</strong><button id="reset">恢复初始布局</button></div>
  <table aria-live="polite">
    <thead><tr id="names"></tr></thead>
    <tbody><tr id="left"></tr><tr id="up"></tr></tbody>
  </table>
  <small class="dim">以墙左边和地面为起点量到钉子中心。三幅画的中心均离地 155 cm，挂点均在框顶正中往下 5 cm。</small>
</section>
<script>
(()=>{
  const root=document.getElementById('wall-demo'), el=id=>root.querySelector('#'+id);
  const W=360,H=260,sofa=220,frames=ui.data.frames;
  const art={'海':['sea','#638da9'],'山':['ridge','#315b4e'],'月':['moon','#273756']};
  const total=frames.reduce((s,f)=>s+f.width,0), limit=(W-total)/2;
  let order=frames.slice(),gap=12,positions=[];
  el('gap').max=el('exact').max=limit;
  function draw(){
    const width=total+2*gap, show=el('marks').checked;
    let x=(W-width)/2;
    positions=order.map(f=>{
      const p={name:f.name,x:x+f.width/2,y:155+f.height/2-5};
      x+=f.width+gap;
      return p;
    });
    el('span').textContent='整组宽 '+width+' cm';
    el('ratio').textContent='约为沙发宽的 '+Math.round(width/sofa*100)+'%';
    el('pictures').innerHTML=order.map((f,i)=>{
      const w=f.width,h=f.height,p=positions[i];
      return `<g transform="translate(${p.x-w/2} ${H-155-h/2})" opacity="${show?.45:1}">
        <rect width="${w}" height="${h}" fill="#493d33" filter="url(#shade)"/>
        <rect x="1.5" y="1.5" width="${w-3}" height="${h-3}" fill="#faf6ec"/>
        <use href="#${art[f.name][0]}" x="5" y="5" width="${w-10}" height="${h-10}"/>
      </g>`;
    }).join('');
    el('pins').innerHTML=show?positions.map(p=>{
      const y=H-p.y;
      return `<g transform="translate(${p.x} 0)">
        <path d="M0 0V${y}" stroke="#9b351e" stroke-dasharray="2 2" fill="none"/>
        <rect x="-21" y="15" width="42" height="16" rx="3" fill="#87311f"/>
        <text y="26.5" text-anchor="middle" font-size="10" font-weight="600" fill="white">${p.x}</text>
        <circle cy="${y}" r="4.5" fill="white" stroke="#9b351e" stroke-width="1.4"/>
        <path d="M-3 ${y}h6M0 ${y-3}v6" stroke="#9b351e" stroke-width="1.3"/>
      </g>`;
    }).join('')+'<text x="180" y="47" text-anchor="middle" font-size="9" fill="#632615" stroke="#f4efe5" stroke-width="3" paint-order="stroke">距墙左边（cm）</text>':'';
    root.querySelectorAll('.artname').forEach((item,i)=>{
      const name=order[i].name;
      item.innerHTML='<i style="background:'+art[name][1]+'"></i>'+name;
    });
    el('names').innerHTML='<th scope="col">位置</th>'+positions.map((p,i)=>'<th scope="col">'+['左','中','右'][i]+' · '+p.name+'</th>').join('');
    el('left').innerHTML='<th scope="row">距墙左边</th>'+positions.map(p=>'<td>'+p.x+'</td>').join('');
    el('up').innerHTML='<th scope="row">离地高度</th>'+positions.map(p=>'<td>'+p.y+'</td>').join('');
  }
  function swap(i){[order[i],order[i+1]]=[order[i+1],order[i]];draw()}
  el('swapL').onclick=()=>swap(0);
  el('swapR').onclick=()=>swap(1);
  el('marks').onchange=draw;
  el('gap').oninput=()=>{gap=el('gap').valueAsNumber;el('exact').value=gap;draw()};
  el('exact').oninput=()=>{
    const field=el('exact');
    if(field.value!==''&&field.validity.valid){gap=field.valueAsNumber;el('gap').value=gap;draw()}
  };
  el('exact').onchange=()=>{
    const field=el('exact');
    if(field.value!==''&&!field.validity.valid){
      gap=Math.min(limit,Math.max(0,Math.round(field.valueAsNumber*2)/2));
    }
    field.value=el('gap').value=gap;draw();
  };
  el('reset').onclick=()=>{
    order=frames.slice();gap=12;el('gap').value=el('exact').value=gap;el('marks').checked=false;draw();
  };
  draw();
  ui.context(()=>({从左到右:order.map(f=>f.name),画框净间距厘米:gap,钉位厘米:positions.map(p=>({画:p.name,距墙左边:p.x,离地:p.y}))}));
})();
</script>
```
