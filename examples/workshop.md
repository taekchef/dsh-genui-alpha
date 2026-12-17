预计 **32 人**来参加工作坊，按每人 2 份材料准备，再多留 6 份，刚好用完 700 元预算。

```dsh-ui
<div class="stack">
  <div class="overview">
    <div><span class="label">采购量</span><strong class="metric" id="amount">70</strong> 份</div>
    <div><span class="label">总费用</span><strong class="metric" id="cost">700</strong> 元</div>
    <div><span class="label" id="remain">预算结余</span><strong class="metric" id="balance">0</strong> 元</div>
  </div>
  <div style="display:flex;gap:3px;height:10px;border-radius:4px;overflow:hidden;background:var(--soft)">
    <div id="base" style="background:var(--accent)"></div><div id="extra" style="background:var(--green)"></div><div id="over" style="background:var(--red)"></div>
  </div>
  <div class="row" style="font-size:13px"><span id="used" data-tone="info"></span><span data-tone="success">6 份备用</span><span class="push dim">10 元 / 份</span></div>
  <label>到场人数 <output style="float:right;font-weight:600" id="attend">32 人</output>
    <input id="people" type="range" min="20" max="45" value="32">
  </label>
  <div class="notice" id="warning"></div>
</div>
<script>
const $=id=>document.getElementById(id)
function update(){
  const n=+$('people').value, count=n*2+6, gap=700-count*10
  $('amount').textContent=count
  $('cost').textContent=count*10
  $('balance').textContent=Math.abs(gap)
  $('remain').textContent=gap<0?'超出预算':'预算结余'
  $('balance').dataset.tone=gap<0?'danger':'success'
  $('attend').value=n+' 人'
  $('used').textContent='每人 2 份，共 '+n*2+' 份'
  const scale=Math.max(70,count)
  $('base').style.width=100*Math.min(70,n*2)/scale+'%'
  $('extra').style.width=100*Math.min(6,Math.max(0,70-n*2))/scale+'%'
  $('over').style.width=100*Math.max(0,count-70)/scale+'%'
  $('warning').dataset.tone=gap<0?'danger':gap===0?'warning':'success'
  $('warning').textContent=gap<0?'超支 '+(-gap)+' 元。若保留备用材料，人数上限为 32 人。':gap===0?'预算刚好用完。再多来 1 人，就要多花 20 元。':'还可多接待 '+gap/20+' 人，仍能保留 6 份备用材料。'
}
$('people').oninput=update
update()
ui.context(()=>({到场人数:+$('people').value,采购份数:+$('amount').textContent,预算元:700,每份元:10}))
</script>
```
