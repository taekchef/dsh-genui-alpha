**建议约周二（12 月 15 日）14:00–16:00 在图书馆做课设。** 周四同一时段也行，周一最早能从 15:20 开始。

我按两条通知里的“本周”指第 8 教学周排课。调课后，**周五的数据结构和设计史在 14:30–15:05 冲突了 35 分钟**，建议提前跟老师确认怎么安排。

```dsh-ui
<style>
.week {font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums}
.week header {margin-bottom:10px}
.week section {display:grid;grid-template-columns: .67fr 1.25fr 1.6fr 1.28fr;gap:10px;padding:12px 0;border-top:1px solid var(--line);align-items:start}
.week .head {padding:7px 0;font-size:12px}
.week small,.week time {display:block;font-size:12px}
.week time {white-space:nowrap}
.week .course + .course {margin-top:9px}
.week .ok {color:var(--accent);font-weight:600}
.week .clash {border-inline-start:3px solid var(--warn);padding-inline-start:9px}
.week footer {border-top:1px solid var(--line);padding-top:10px;font-size:12px}
@media(max-width:540px){
.week .head {display:none}
.week section {grid-template-columns:46px minmax(0,1fr) 97px;gap:8px}
.week .day {grid-row:1/3}
.week .am,.week .pm {grid-column:2}
.week .empty {display:none}
.week .slot {grid-column:3;grid-row:1/3}
.week .slot::before {content:"下午空档";display:block;font-size:12px;color:var(--muted)}
}
</style>
<div class="week">
<header class="row"><strong>第 8 教学周 · 双周</strong><small class="push dim">单周的大学体育本周不上</small></header>
<section class="head dim" aria-hidden="true"><span>日期</span><span>上午</span><span>下午</span><span>下午空档</span></section>
<section>
<div class="day"><b>周一</b><small class="dim">12/14</small></div>
<div class="am">高数<time>08:00–09:35</time><small class="dim">理 A201</small></div>
<div class="pm">大学英语<time>13:30–15:05</time><small class="dim">文 302</small></div>
<div class="slot"><span class="ok">可约</span><time>15:20–18:00</time></div>
</section>
<section>
<div class="day"><b>周二</b><small class="dim">12/15</small></div>
<div class="am">数据结构<time>10:00–11:35</time><small class="dim">信 205</small></div>
<div class="pm dim">经济学已取消<small>不补课</small></div>
<div class="slot"><span class="ok">可约</span><time>13:00–18:00</time></div>
</section>
<section>
<div class="day"><b>周三</b><small class="dim">12/16</small></div>
<div class="am empty dim">无课</div>
<div class="pm">计算机实验<time>13:00–16:10</time><small class="dim">实验楼 401</small></div>
<div class="slot"><span class="dim">仅 1 小时 35 分</span><time>16:25–18:00</time></div>
</section>
<section>
<div class="day"><b>周四</b><small class="dim">12/17</small></div>
<div class="am">高数<time>08:00–09:35</time><small class="dim">理 A201</small></div>
<div class="pm dim">设计史调至周五</div>
<div class="slot"><span class="ok">可约</span><time>13:00–18:00</time></div>
</section>
<section>
<div class="day"><b>周五</b><small class="dim">12/18</small></div>
<div class="am empty dim">无课</div>
<div class="pm clash">
<div class="course">数据结构<time>13:30–15:05</time><small class="dim">信 205</small></div>
<div class="course">设计史 · 调入<time>14:30–16:05</time><small class="dim">艺 102</small></div>
</div>
<div class="slot"><span class="dim">最长 1 小时 40 分</span><time>16:20–18:00</time></div>
</section>
<footer class="dim">空档取 13:00–18:00 内最长的连续时段，已在每节课前后各留 15 分钟走路。标“可约”的时段能连续做满两小时。</footer>
</div>
```
