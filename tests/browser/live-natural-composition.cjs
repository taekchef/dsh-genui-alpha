const assert=require('node:assert/strict')

exports.source=`@js
const [n,set]=useState(8)
function Card({n}) {
  return <Surface><Text>剩余</Text><Theme accent="teal"><Value unit="米">{n}</Value></Theme><Text>估算值</Text></Surface>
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
</Viewport>`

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
    assert.equal(await slider.inputValue(),'9')
  }
}
