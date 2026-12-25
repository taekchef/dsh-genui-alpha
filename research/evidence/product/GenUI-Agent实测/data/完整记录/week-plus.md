建议约 **周二（12 月 15 日）14:00–16:00**，周四同一时段也方便。周一可以晚点开始，周三、周五都凑不够两小时。

**周五有撞课**。调来的设计史和数据结构在 14:30–15:05 重叠了 35 分钟，建议提前找老师确认怎么安排。

```dsh-ui
<style>
.week { font-variant-numeric:tabular-nums; line-height:1.45; }
.week h3 { font-size:1.05em; margin:0; }
.week .sub { color:var(--muted); font-size:.86em; }
.week table { width:100%; table-layout:fixed; border-collapse:collapse; margin:8px 0 0; }
.week th,.week td { text-align:left; vertical-align:top; padding:10px 5px; border-bottom:1px solid var(--line); }
.week thead th { color:var(--muted); font-weight:500; font-size:.86em; padding-top:5px; padding-bottom:6px; }
.week tr > :first-child { width:17%; padding-left:0; }
.week tr > :nth-child(2) { width:36%; }
.week td:last-child { padding-right:0; }
.week tbody th { font-weight:600; }
.week time,.week small { display:block; font-size:.85em; font-weight:400; }
.week time { white-space:nowrap; }
.week small { color:var(--muted); }
.week b { font-weight:600; }
.week .changed { color:var(--accent); font-size:.86em; }
.week .clash { border-left:3px solid var(--warn); padding-left:8px; }
.week .clash > div+div { margin-top:7px; }
.week .slots { margin-top:22px; }
.week .axis,.week .slot { display:grid; grid-template-columns:2.4em minmax(0,1fr) 5.2em; gap:10px; align-items:center; }
.week .axis { margin:12px 0 4px; }
.week .ticks { display:flex; justify-content:space-between; color:var(--muted); font-size:.78em; margin:0 -.6em; }
.week .slot { min-height:33px; font-size:.92em; }
.week .track { height:8px; border-radius:4px; background:var(--line); }
.week .bar { height:100%; background:var(--accent); border-radius:4px; margin-left:var(--start); }
.week .short .bar { background:var(--muted); opacity:.65; }
.week .length { text-align:right; font-size:.91em; white-space:nowrap; }
.week .short .length { color:var(--muted); }
.week .range { margin-top:3px; font-size:.9em; }
@media (max-width:420px) { .week { font-size:14px; } .week .where { display:block; } }
</style>
<section class="week">
  <div class="row"><h3>第 8 教学周 · 双周</h3><span class="push sub">12 月 14 日至 18 日</span></div>
  <table aria-label="已按两条临时通知更新的课程表">
    <thead><tr><th>日期</th><th>上午</th><th>下午</th></tr></thead>
    <tbody>
      <tr><th>周一<small>12/14</small></th><td><b>高数</b><time>08:00–09:35</time><small>理 A201</small></td><td><b>大学英语</b><time>13:30–15:05</time><small>文 302</small></td></tr>
      <tr><th>周二<small>12/15</small></th><td><b>数据结构</b><time>10:00–11:35</time><small>信 205</small></td><td>无课<small class="changed">经济学取消，不补课</small></td></tr>
      <tr><th>周三<small>12/16</small></th><td class="dim">无课</td><td><b>计算机实验</b><time>13:00–16:10</time><small>实验楼 401</small></td></tr>
      <tr><th>周四<small>12/17</small></th><td><b>高数</b><time>08:00–09:35</time><small>理 A201</small></td><td>无课<small class="changed">设计史移至周五</small><small>大学体育仅单周上课</small></td></tr>
      <tr><th>周五<small>12/18</small></th><td class="dim">无课</td><td><div class="clash"><div><b>数据结构</b><time>13:30–15:05</time><small>信 205</small></div><div><b>设计史</b> <span class="changed">调入</span><time>14:30–16:05</time><small>艺 102（新教室）</small></div></div></td></tr>
    </tbody>
  </table>
  <div class="slots">
    <h3>图书馆连续空档</h3>
    <div class="sub">每门课前后各留 15 分钟走路，按 13:00–18:00 内最长的空档计算。</div>
    <div class="axis" aria-hidden="true"><div></div><div class="ticks"><span>13</span><span>14</span><span>15</span><span>16</span><span>17</span><span>18</span></div></div>
    <div id="free"></div>
  </div>
</section>
<script>
const days = [['一',140],['二',0],['三',205],['四',0],['五',200]];
const clock = n => String(13+Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
for (const [day,start] of days) {
  const enough = 300-start >= 120;
  const el = document.createElement('div');
  el.className = 'slot'+(enough?'':' short');
  const duration = Math.floor((300-start)/60)+'小时'+((300-start)%60 ? (300-start)%60+'分' : '');
  el.innerHTML = '<span>周'+day+'</span><div><div class="track"><div class="bar" style="--start:'+start/3+'%"></div></div><div class="range">'+clock(start)+'–18:00</div></div><span class="length">'+duration+'<small>'+(enough?'可约':'不足两小时')+'</small></span>';
  document.getElementById('free').append(el);
}
</script>
```
