const assert=require('node:assert/strict')

exports.source=`@js
const jobs=[
 {项目:"排版",甲:5,乙:7,起:0,止:13,开始:2,完成:11,验收:12},
 {项目:"印刷",甲:-3,乙:null,起:5,止:20,开始:7,完成:19,验收:null},
 {项目:"装订",甲:0,乙:6,起:16,止:23,开始:14,完成:24,验收:25}
]
const at=useInspect(jobs,"项目")
@end

<Plot data={jobs} x="项目" y={["甲","乙"]} height={164} inspect={at}><BarMark/></Plot>
<Plot data={jobs} x="项目" y={["甲","乙"]} height={164}><BarMark stack/></Plot>
<Plot data={jobs} unit="分钟" inspect={at}>
  <IntervalMark row="项目" start="起" end="止" format="number"/>
  <IntervalMark row="项目" start="开始" end="完成"/>
  <RuleX value={20} label="目标"/>
  <DotMark x="验收"/>
</Plot>
<Table data={jobs} columns={["项目","甲","乙"]} inspect={at}/>
<Plot data={[{t:0,v:2,w:4,l:1,h:3,b:-4,c:6},{t:1,v:5,w:8,l:4,h:6,b:-2,c:9}]} x="t" y={["v","w"]}>
  <AreaMark lower="b" upper="c"/>
  <AreaMark lower="l" upper="h"/>
  <DotMark where={n=>n<4} tone="danger"/>
  <DotMark where={n=>n>=4}/>
</Plot>`

exports.exercise=async(page,f)=>{
  await page.setViewportSize({width:320,height:850})
  const charts=f.locator('.chart')
  const grouped=charts.nth(0),stacked=charts.nth(1)
  const rects=chart=>chart.locator('.la-segment').evaluateAll(elements=>elements.map(el=>{
    const {left,right,top,bottom}=el.getBoundingClientRect()
    return {left,right,top,bottom}
  }))
  const [a,b,c,d]=await rects(grouped)
  assert(a.right<b.left&&b.right<c.left&&c.right<d.left)
  assert(Math.abs(a.bottom-b.bottom)<1 && Math.abs(c.top-a.bottom)<1)
  const [lo,hi]=await rects(stacked)
  assert(Math.abs(lo.left-hi.left)<1 && Math.abs(lo.top-hi.bottom)<1)
  await grouped.locator('.la-segment').nth(2).click()
  await f.locator('tr.pin').filter({hasText:'印刷'}).waitFor()
  await f.locator('.chart-tip.fixed').filter({hasText:'缺测'}).waitFor()
  const timeline=f.locator('.interval')
  const track=timeline.locator('.int-row:not(.int-axis) .int-track').first()
  assert.equal(await track.locator('.int-fill').count(),2)
  await timeline.locator('.int-btn.chosen').filter({hasText:'5–20'}).waitFor()
  const offset=target=>target.evaluate(el=>{
    const track=el.closest('.int-track').getBoundingClientRect()
    const rect=el.getBoundingClientRect()
    return (rect.left+rect.width/2-track.left)/track.width
  })
  const dot=track.locator('.int-dot')
  assert(Math.abs(await offset(dot)-12/25)<.01)
  assert(Math.abs(await offset(track.locator('.int-rule'))-20/25)<.01)
  await dot.click()
  await f.locator('tr.pin').filter({hasText:'排版'}).waitFor()
  await timeline.locator('.int-info b').filter({hasText:'验收 12 分钟'}).waitFor()
  await track.locator('button').press('Escape')
  await f.locator('tr.pin').waitFor({state:'detached'})
  await track.locator('button').press('End')
  await timeline.locator('.int-btn:focus').press('Enter')
  await f.locator('tr.pin').filter({hasText:'装订'}).waitFor()
  const mixed=f.locator('.plot').last()
  const shapes=await mixed.locator('polygon.la-area').evaluateAll(els=>els.map(el=>el.getAttribute('points')))
  assert.equal(shapes.length,2)
  assert.notEqual(shapes[0],shapes[1])
  await mixed.locator('.legend').filter({hasText:'b 至 c'}).filter({hasText:'l 至 h'}).waitFor()
  const points=mixed.locator('.la-dot')
  const positions=await points.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().y))
  assert.equal(positions.length,4)
  assert.equal(new Set(positions).size,4)
  await points.last().click()
  const tip=mixed.locator('.chart-tip.fixed')
  await tip.waitFor()
  assert.deepEqual(await tip.locator('b').allTextContents(),['5','8','−2','9','4','6'])
  assert.deepEqual(await tip.locator('span').allTextContents(),['v','w','b','c','l','h'])
}
