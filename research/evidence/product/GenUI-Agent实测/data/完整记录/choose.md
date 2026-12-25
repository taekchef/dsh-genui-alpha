按你每周去公司 3 天、最在意路上耗时的情况，我会选**望河公寓**。首年多花 **5,383 元**，能省 **144 小时**，相当于 18 个 8 小时工作日。换个角度看，每个到岗日花 **37.38 元**，就能早晚各省半小时。

唯一要先掂量的是现金压力。望河搬进去当天要多拿出 **10,755 元**。如果这会动用应急储备，我会选桂花里。

```dsh-ui
<style>
#rent {font-variant-numeric:tabular-nums}
#rent table {width:100%;border-collapse:collapse}
#rent th,#rent td {padding:10px 2px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
#rent tr>*:first-child {text-align:left}
#rent .total {font-weight:650}
#rent .detail {font-size:.88em;line-height:1.65;margin:8px 0}
#rent select {font:inherit;padding:3px 7px}
#rent .summary {margin-top:12px;line-height:1.6}
@media(max-width:400px){#rent table{font-size:13px}}
</style>
<section id="rent">
  <div class="row">
    <label>每周到公司 <select id="days" aria-label="每周到公司天数"></select> 天</label>
    <span class="push dim" id="trips"></span>
  </div>
  <table aria-label="两套房首年费用和通勤时间">
    <thead><tr><th scope="col">首年明细</th><th scope="col">桂花里</th><th scope="col">望河公寓</th></tr></thead>
    <tbody>
      <tr><th scope="row">房租和物业</th><td>42,840 元</td><td>47,400 元</td></tr>
      <tr><th scope="row">中介费</th><td>0 元</td><td>1,975 元</td></tr>
      <tr><th scope="row">通勤费</th><td id="fare"></td><td>0 元</td></tr>
      <tr class="total"><th scope="row">全年支出</th><td id="annual"></td><td>49,375 元</td></tr>
      <tr><th scope="row">每天往返</th><td>地铁 84 分钟</td><td>骑车 24 分钟</td></tr>
      <tr class="total"><th scope="row">全年通勤</th><td id="metro"></td><td id="bike"></td></tr>
      <tr><th scope="row">搬入时付款</th><td>7,020 元</td><td>17,775 元</td></tr>
    </tbody>
  </table>
  <div id="delta" class="soft summary" aria-live="polite"></div>
  <p class="dim detail">桂花里首付含一个月押金、首月房租和物业费。望河首付含一个月押金、三个月房租和中介费。全年支出已计入预付房租，排除可退押金和两边相同的水电网费。</p>
</section>
<script>
const el = id => document.getElementById(id);
const days = el('days');
for(let d=0;d<=7;d++) days.add(new Option(d,d,d===3,d===3));
const money = n => n.toLocaleString('zh-CN')+' 元';
function calculate(){
  const n = Number(days.value)*48;
  const extra = 49375-42840-8*n;
  el('trips').textContent = '48 周 · 共 '+n+' 天';
  el('fare').textContent = money(n*8);
  el('annual').textContent = money(42840+n*8);
  el('metro').textContent = +(n*84/60).toFixed(1)+' 小时';
  el('bike').textContent = +(n*24/60).toFixed(1)+' 小时';
  el('delta').textContent = n ? '选望河每月平均多花 '+money(Math.round(extra/12))+'，全年省下 '+n+' 小时。每省 1 小时花 '+(extra/n).toFixed(2)+' 元。' : '全年不用通勤，桂花里能省 '+money(extra)+'。';
}
days.addEventListener('change',calculate);
calculate();
ui.context(()=>({每周到公司天数:Number(days.value),全年通勤周数:48}));
</script>
```
