早会上建议这样讲：

> **本周访问人数涨了 52%，报名却从 226 人降到 221 人。** 社群和搜索的报名率都提高了，但来访的人少了，合计少了 31 人报名。投放渠道多了 26 人报名，没补上这个缺口。投放每获得一个报名的花费还从 60 元涨到了 100 元，建议先查清哪些投放渠道拉低了报名率，再决定要不要加预算。

```dsh-ui
<style>
#weekly{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:clamp(12px,3.6vw,14px)}
#weekly :is(th,td){padding:10px 3px;text-align:right;border-bottom:1px solid var(--line)}
#weekly th:first-child{text-align:left}
#weekly thead th{font-weight:400;color:var(--muted)}
#weekly tbody th{font-weight:500}
#weekly tfoot :is(th,td){font-weight:650;border-bottom:0}
#weekly .rate{display:inline-grid;grid-template-columns:3.6em 1.4em 3.6em;align-items:center}
#weekly .arrow{text-align:center;color:var(--muted)}
#weekly .change{position:relative;display:inline-block;width:5.2em;text-align:center;padding:3px 0}
#weekly .change::before{content:"";position:absolute;left:var(--start);width:var(--length);inset-block:0;background:var(--tone);opacity:.19;border-radius:2px}
#weekly .change::after{content:"";position:absolute;left:50%;inset-block:0;width:1px;background:var(--line);z-index:-1}
</style>
<table id="weekly" aria-label="各来源本周与上周的变化">
<thead><tr><th scope="col">来源</th><th scope="col">访问增减</th><th scope="col">报名率 · 上周 → 本周</th><th scope="col">报名增减</th></tr></thead>
<tbody></tbody><tfoot></tfoot>
</table>
<script>
const rows = ui.data.rows;
const total = ['合计', ...[1,2,3,4].map(i=>rows.reduce((n,r)=>n+r[i],0))];
const signed = n=>n.toLocaleString('zh-CN',{signDisplay:'exceptZero'});
const pct = (n,d)=>(100*n/d).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%';
const largest = Math.max(...rows.map(r=>Math.abs(r[4]-r[2])));
function line([name,a,b,c,d]){
  const diff=d-b, len=Math.abs(diff)/largest*50;
  return `<tr><th scope="row">${name}</th><td>${signed(c-a)}</td><td><span class="rate"><span>${pct(b,a)}</span><span class="arrow">→</span><span>${pct(d,c)}</span></span></td><td><span class="change" style="--start:${diff<0?50-len:50}%;--length:${len}%;--tone:var(${diff<0?'--warn':'--accent'})">${signed(diff)}</span></td></tr>`;
}
document.querySelector('#weekly tbody').innerHTML=rows.map(line).join('');
document.querySelector('#weekly tfoot').innerHTML=line(total);
</script>
```

会上把“新增用户”改成“访问人数”。数据只按周去重，没区分新老用户，也没有成交或留存数据，暂时无法判断拉新效果和长期回报。
