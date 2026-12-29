const assert=require('node:assert/strict')

exports.source=`@js
const [n,set]=useState(8)
function Card({n}) {
  return <Surface><Text>剩余</Text> <Theme accent="teal"><Value unit="米">{n}</Value></Theme> <Text>估算值</Text></Surface>
}
@end
<Grid columns={2}>
  <Card n={n}/>
  <Box><Text>预计</Text><Value>{n+1}</Value></Box>
</Grid>

<Box><Text>前方还有</Text><Value unit="米">{n}</Value><Text>。</Text></Box>

<Field label="进度"><Slider min={0} max={20} value={n} onChange={set}/></Field>

<Scene alt="小字" viewBox="0 0 520 90">
  <g adaptive={false} fontSize="12">
    <text x="50" y="25">一</text>
    <text x="90" y="65">二</text>
  </g>
</Scene>

<Viewport zoom={false}>
  <Scene alt="固定视野" viewBox="0 0 520 90">
    <g adaptive={false} fontSize="12">
      <text x="50" y="25">一</text>
      <text x="90" y="65">二</text>
    </g>
  </Scene>
</Viewport>

<Grid columns={2}>
  <Surface><Text>播放</Text> <Value unit="次">{n}</Value></Surface>
  <Theme accent="rose">
    <Surface><Stack><Text>导出成功且被保存的总次数</Text><Value unit="次">{n+1}</Value></Stack></Surface>
  </Theme>
</Grid>

<Split min={120}>
  <Box><Text>预计还要</Text><Value unit="分钟">{n}</Value><Text>。</Text></Box>
  <Surface><Text>预计还要</Text><Theme accent="teal"><Value unit="分钟">{n}</Value><Text>。</Text></Theme></Surface>
</Split>

<Box>走到 <Theme accent="teal"><Text tone="accent">入口</Text><Value unit="米">{n}</Value></Theme> 后左转</Box>

<Row><Text>累计</Text><Value unit="次">{n}</Value></Row>
<Row><Text>计划</Text><Theme accent="rose"><Value layout={{grow:1}} unit="次">{n}</Value></Theme></Row>
<Row align="end"><Text align="end" layout={{grow:1}}>对齐</Text><Text>此处</Text></Row>

<Grid columns={2}>
  <Surface><Text>计划工期</Text><Value unit="个工作日">{1234567890}</Value></Surface>
  <Surface><Text>预计工期</Text><Value unit="个工作日">{n}</Value></Surface>
</Grid>
<Grid columns={2} min={192}>
  <Surface><Text>线路</Text><Value unit="公里">{n}</Value></Surface>
  <Surface><Text>绕行</Text><Value unit="公里">{n+1}</Value></Surface>
</Grid>`

exports.exercise=async(page,f)=>{
  const slider=f.getByRole('slider',{name:'进度'})
  await slider.press('ArrowRight')
  await f.locator('.grid .value b').first().getByText('9',{exact:true}).waitFor()
  const diagram=f.locator('svg[aria-label="小字"]')
  const zoomable=f.locator('.zoomable')
  await page.setViewportSize({width:320,height:850})
  await zoomable.waitFor()
  assert.equal(await zoomable.count(),1)
  assert.equal(await f.locator('.viewport .viewport').count(),0)
  const width=async()=>diagram.evaluate(n=>n.getBoundingClientRect().width)
  const before=await width()
  await diagram.dblclick()
  await f.getByText('200%',{exact:true}).waitFor()
  await diagram.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)))
  assert(Math.abs(await width()-2*before)<1)
  await zoomable.press('Home')
  await f.getByText('100%',{exact:true}).waitFor()
  // Shrinking the same drawing can require more than twofold zoom.
  await page.setViewportSize({width:212,height:850})
  await diagram.evaluate(el=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  await diagram.dblclick()
  await f.getByText('300%',{exact:true}).waitFor()
  await zoomable.press('Home')
  await f.getByText('100%',{exact:true}).waitFor()
  for(const w of [320,664]){
    await page.setViewportSize({width:w,height:850})
    if(w===664)await zoomable.waitFor({state:'detached'})
    const positions=await f.locator('.live').evaluate(live=>{
      const bounds=e=>e.getBoundingClientRect()
      const rects=[...live.querySelectorAll('.grid .surface .txt,.grid .surface .value')].map(bounds)
      const sentence=live.querySelector('.grid + .flow')
      return [rects[0].bottom<=rects[1].top,rects[1].bottom<=rects[2].top,
        sentence.querySelectorAll('p').length,sentence.textContent]
    })
    assert.deepEqual(positions,[true,true,1,'前方还有9米。'])
    const layout=await f.locator('.live').evaluate(root=>{
      const box=n=>n.getBoundingClientRect()
      const grid=root.querySelectorAll('.grid')[1]
      const [a,b]=Array.from(grid.querySelectorAll('.value'),box)
      const split=root.querySelector('.split')
      const [plain,grown,aligned]=root.querySelectorAll('.row')
      const value=row=>getComputedStyle(row.querySelector('.value')).fontSize
      const right=aligned.querySelector('.txt')
      const [long,fixed]=Array.from(root.querySelectorAll('.grid')).slice(-2)
      const oneLine=g=>box(g.firstElementChild).top===box(g.lastElementChild).top
      const suffix=long.querySelector('small')
      return {
        both:a.right<b.left && Math.abs(a.top-b.top)<1,
        sentences:Array.from(split.querySelectorAll('p'),p=>p.textContent),
        joined:Array.from(split.nextElementSibling.querySelectorAll('p'),p=>p.textContent),
        grow:value(plain)===value(grown) && getComputedStyle(grown).alignItems==='baseline',
        explicit:box(right).width===box(right.parentElement).width && getComputedStyle(aligned).alignItems==='end',
        compact:[oneLine(long),oneLine(fixed)],
        together:suffix.getClientRects().length===1 && box(suffix).top<box(long.querySelector('b')).bottom
      }
    })
    assert.deepEqual(layout,{both:true,sentences:['预计还要9分钟。','预计还要9分钟。'],
      joined:['走到 入口9米 后左转'],grow:true,explicit:true,compact:[w===664,w===664],together:true})
    assert.equal(await slider.inputValue(),'9')
  }
}
