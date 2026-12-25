我倾向选**望河公寓**，前提是搬家时多掏的 **10,755 元**不会挤占你的应急金。按每周到公司 3 天算，第一年多花 **5,383 元**，能省下 **144 小时**，相当于 18 个工作日。对你来说，最直观的收益是每个到岗日早上能晚出门半小时，晚上能早到家半小时。

```dsh-ui
<style>
#homes{font-variant-numeric:tabular-nums;line-height:1.5}
#homes .line{display:flex;align-items:center;justify-content:space-between;gap:10px}
#homes select{font:inherit;color:inherit;background:var(--paper);border:1px solid var(--line);border-radius:7px;padding:4px 8px}
#homes .track{background:var(--mild);height:9px;border-radius:5px;overflow:hidden;margin:5px 0 12px}
#homes .track i{display:block;height:100%;border-radius:inherit;background:var(--accent)}
#homes .track .far{background:var(--muted)}
#homes table{width:100%;font-size:clamp(13px,3.5vw,15px);border-collapse:collapse}
#homes th,#homes td{padding:7px 2px;text-align:right;border-bottom:1px solid var(--line)}
#homes th:first-child,#homes td:first-child{text-align:left}
#homes .total{font-weight:650}
#homes .minor{font-size:13px}
#homes summary{cursor:pointer;padding:8px 0}
</style>
<section id="homes" class="stack">
  <div class="line"><strong>一年花在路上的时间</strong><label>每周到岗 <select id="days" aria-label="每周到岗天数"><option value="1">1 天</option><option value="2">2 天</option><option selected value="3">3 天</option><option value="4">4 天</option><option value="5">5 天</option><option value="6">6 天</option><option value="7">7 天</option></select></label></div>
  <div>
    <div class="line"><span>桂花里 <small class="dim">地铁往返 84 分钟</small></span><b id="longtime"></b></div>
    <div class="track"><i class="far" style="width:100%"></i></div>
    <div class="line"><span>望河公寓 <small class="dim">骑车往返 24 分钟</small></span><b id="shorttime"></b></div>
    <div class="track"><i style="width:28.5714%"></i></div>
    <div class="soft" id="value" aria-live="polite"></div>
  </div>
  <table aria-label="首年支出与入住时付款，单位元">
    <thead><tr><th>费用（元）</th><th>桂花里</th><th>望河公寓</th></tr></thead>
    <tbody>
      <tr><td>全年房租</td><td>41,400</td><td>47,400</td></tr>
      <tr><td>全年物业费</td><td>1,440</td><td>已含</td></tr>
      <tr><td>一次性中介费</td><td>0</td><td>1,975</td></tr>
      <tr><td>全年通勤费</td><td id="fare"></td><td>0</td></tr>
      <tr class="total"><td>第一年支出</td><td id="year"></td><td>49,375</td></tr>
      <tr class="total"><td>入住时需付</td><td>7,020</td><td>17,775</td></tr>
    </tbody>
  </table>
  <div class="dim minor">按 48 个通勤周计算，水电网费相同，已略去。入住付款含可退押金，预付的房租等已计入全年支出，两行不用相加。</div>
  <details class="minor"><summary>查看入住时的付款明细</summary>
    <div>桂花里押一付一，押金 3,450 ＋ 首月租金 3,450 ＋ 当月物业费 120。</div>
    <div style="margin-top:6px">望河公寓押一付三，押金 3,950 ＋ 三个月租金 11,850 ＋ 中介费 1,975。</div>
  </details>
</section>
<script>
const el=id=>document.getElementById(id), money=n=>n.toLocaleString('zh-CN'), duration=m=>Math.floor(m/60)+' 小时'+(m%60?' '+m%60+' 分':'');
function update(){
 const trips=Number(el('days').value)*48, fare=8*trips, cost=42840+fare, extra=49375-cost;
 el('longtime').textContent=duration(84*trips);
 el('shorttime').textContent=duration(24*trips);
 el('fare').textContent=money(fare);
 el('year').textContent=money(cost);
 el('value').innerHTML='选望河全年多花 <b>'+money(extra)+' 元</b>，省下 <b>'+trips+' 小时</b>。每省 1 小时，相当于花 <b>'+(extra/trips).toFixed(2)+' 元</b>。';
}
el('days').addEventListener('change',update);update();
ui.context(()=>({每周到岗天数:Number(el('days').value)}));
</script>
```

签约前，我会在上班高峰从望河实际骑到公司，算上取车、停车和走到工位的时间。如果 12 分钟基本靠谱，雨天也有方便的替代路线，这笔钱就值得花。
