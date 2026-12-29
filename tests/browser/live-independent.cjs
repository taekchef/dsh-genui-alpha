const assert=require('node:assert/strict')

exports.source=`@js
const samples=[{t:0,n:2},{t:1,n:4},{t:4,n:3}]
@end
<Row>
  <Value label="起点" value={0} unit="分钟"/>
  <Stack><Text>含中途休息在内的总时长</Text><Value unit="分钟">{25}</Value></Stack>
  <Value label="重叠" color="accent" unit="分钟">{10}</Value>
</Row>

<Plot unit="分钟" data={[{组:"甲",从:0,到:20},{组:"乙",从:10,到:25}]}>
  <IntervalMark row="组" start="从" end="到" format="number"/>
</Plot>

<Disclosure label="核对">
  <Checkbox label="时间" presentation="task"/>
  <Checkbox label="地点"/>
</Disclosure>

<Plot x="t" y="n" data={samples}><LineMark/><RuleX value={2} label="门槛"/></Plot>
<LineChart x="t" y="n" xType="category" data={samples}/>
<LineChart x="t" y="n" data={samples.map(({t,n})=>({t:String(t),n}))}/>`

exports.exercise=async(page,f)=>{
  await page.setViewportSize({width:320,height:850})
  const tops=await f.locator('.row .value').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().top))
  assert.equal(tops.length,3)
  assert(Math.max(...tops)-Math.min(...tops)<1)
  const open=f.getByRole('button',{name:'核对'})
  await open.click()
  const first=f.getByRole('checkbox',{name:'时间'})
  await first.check()
  await open.click()
  await first.waitFor({state:'hidden'})
  await open.click()
  assert(await first.isChecked())
  assert(!await f.getByRole('checkbox',{name:'地点'}).isChecked())
  const bar=f.getByRole('button',{name:'乙 10–25 分钟'})
  await bar.click()
  await f.locator('.int-info').getByText('10–25 分钟').waitFor()
  assert(await first.isChecked())
  const charts=f.locator('.chart')
  for(const [i,ratio] of [[0,.25],[1,.5],[2,.5]]) {
    const chart=charts.nth(i)
    const [a,b,c]=await chart.locator('.series-line').evaluate(path=>
      path.getAttribute('d').split(/[ML]/).slice(1).map(s=>parseFloat(s)))
    assert(Math.abs((b-a)/(c-a)-ratio)<.0001)
    if(!i)assert(Math.abs(Number(await chart.locator('line.rule').getAttribute('x1'))-(a+c)/2)<.01)
    await chart.click({position:{x:b,y:50}})
    await f.locator('.chart-tip.fixed strong').filter({hasText:/^1$/}).waitFor()
    assert.equal(await chart.getAttribute('aria-valuenow'),'2')
    await chart.press('Escape')
  }
}
