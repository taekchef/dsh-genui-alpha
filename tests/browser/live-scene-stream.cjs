const assert=require('node:assert/strict')

const parts=[`@js
const [active,toggle]=useState(false)
const [point,move]=useState([160,60])
const end=useDrag(point,{label:"终点",onCommit:move})
const stops=[{站点:"南门",x:110},{站点:"北门",x:210}]
const at=useInspect(stops,"站点")
@end

<Viewport pan zoom>
  <Scene viewBox="0 0 320 120" alt="路线">
    <g label="强调路线" selected={active} onPress={()=>toggle(!active)}>
      <rect x="10" y="40" width="76" height="40" rx="5" fill={active?"accent":"muted"}/>
      <text x="48" y="65" textAnchor="middle" fill="surface">路线</text>
    </g>
`,`    <Line a={[86,60]} b={end.point} stroke={active?"accent":"muted"} strokeWidth={3}/>
`,`    <Circle at={end.point} r={7} fill="accent" {...end.bind}/>
`,`    {stops.map(s=><g key={s.站点} {...at.bind(s.站点)}><text x={s.x} y={100} textAnchor="middle">{s.站点}</text></g>)}
`,`  </Scene>
</Viewport>

<Text>{(active?"强调":"普通")+"路线，终点 "+Math.round(point[0])+"，"+(at.display?.站点??"未选")}</Text>`]

exports.source=parts.join('')

exports.exercise=async(page,f)=>{
  const svg=f.locator('.scene svg'),line=svg.locator('line'),grip=svg.locator('.grip')
  const route=f.getByRole('button',{name:'强调路线'})
  const stop=f.getByRole('button',{name:'站点 南门'})
  const next=i=>page.evaluate(([chunk,phase])=>appendSource(chunk,phase),
    [parts[i],i===parts.length-1?'closed':'open'])
  const focused=el=>el.evaluate(node=>node.isConnected && node===document.activeElement)
  for(const width of [320,664]){
    await page.setViewportSize({width,height:850})
    await page.evaluate(source=>setSource(source,'open'),parts[0])
    await route.press('Space')
    await svg.locator('g[aria-pressed=true]').waitFor()
    const button=await route.elementHandle(),plane=await svg.elementHandle()
    const bounds=await plane.boundingBox()

    // A shared point arrives before its handle. The line can already draw.
    await next(1)
    await line.waitFor({state:'attached'})
    assert.equal(await grip.count(),0)
    assert.equal(await line.getAttribute('x2'),'160')
    await next(2)
    const handle=await grip.elementHandle()
    assert(await focused(button))
    assert.deepEqual(await plane.boundingBox(),bounds)
    assert.equal(await route.getAttribute('aria-pressed'),'true')

    // Append inspectable regions while the SVG holds pointer capture.
    const move=x=>page.mouse.move(bounds.x+x*bounds.width/320,bounds.y+bounds.height/2)
    await move(160)
    await page.mouse.down()
    try{
      await move(190)
      await svg.locator('.grip[data-moving]').waitFor()
      await next(3)
      await stop.waitFor()
      assert(await focused(handle))
      assert(Math.abs(Number(await line.getAttribute('x2'))-190)<1)
      await move(220)
    }finally{await page.mouse.up()}
    await svg.locator('.grip[data-moving]').waitFor({state:'detached'})
    await stop.press('Enter')
    await svg.locator('.inspect-item[aria-pressed=true]').waitFor()
    const region=await stop.elementHandle()
    await next(4)
    await f.getByText('强调路线，终点 220，南门').waitFor()
    assert(await focused(region))
    assert.deepEqual(await plane.boundingBox(),bounds)
    await grip.press('Shift+ArrowRight')
    await f.getByText('强调路线，终点 230，南门').waitFor()
    assert.deepEqual(await page.evaluate(()=>statusLog.faults),[])
  }
  // A single Handle is useful before any subsequent paint or closing tags.
  await page.evaluate(s=>setSource(s,'open'),`@js
const [p,setP]=useState([28,40])
@end
<Stack>
  <Scene viewBox="0 0 320 90" alt="测量">
    <Handle label="起点"
      value={p}
      onChange={setP}/>
`)
  const point=f.getByRole('button',{name:/起点/})
  await point.press('ArrowRight')
  const original=await point.elementHandle()
  await page.evaluate(s=>appendSource(s,'closed'),`  </Scene>

  **横坐标** {p[0]}

  纵坐标 {p[1]} 米

</Stack>`)
  await f.getByText('横坐标 29',{exact:true}).waitFor()
  await f.getByText('纵坐标 40 米',{exact:true}).waitFor()
  assert(await focused(original))
  assert.deepEqual(await page.evaluate(()=>statusLog.faults),[])

  // A drawing already positioned in the scene must move once, even as
  // previews recalculate its absolute coordinates or a later layer arrives.
  await page.evaluate(s=>setSource(s,'open'),`@js
const [n,set]=useState(2)
const [p,move]=useState([250,92])
const x=32+n*24
@end
<Scene viewBox="0 0 320 130" alt="定位图">
  <Handle label="刻度" value={n} onChange={set} min={0} max={10}
    from={[32,45]} to={[272,45]} origin={[x,45]}>
    <g><rect x={x-10} y="39" width="20" height="12" fill="accent"/></g>
  </Handle>
`)
  const dial=f.getByRole('slider',{name:'刻度'})
  const el=await dial.elementHandle(),bounds=await svg.boundingBox()
  const center=async(locator,x,y)=>{
    const r=await locator.boundingBox()
    assert(Math.abs(r.x+r.width/2-bounds.x-x*bounds.width/320)<1)
    assert(Math.abs(r.y+r.height/2-bounds.y-y*bounds.height/130)<1)
  }
  const check=async x=>{
    await dial.locator('rect[x="'+(x-10)+'"]').waitFor()
    await center(dial.locator('rect'),x,45)
    await center(dial.locator('.grip-pad'),x,45)
  }
  const move=x=>page.mouse.move(bounds.x+x*bounds.width/320,bounds.y+45*bounds.height/130)
  await check(80)
  await move(73)
  await page.mouse.down()
  try{
    await move(169)
    await check(176)
    await page.evaluate(s=>appendSource(s,'closed'),`  <Handle label="图章" value={p} onChange={move} origin={[300,-12]}>
    <rect x="292" y="-16" width="16" height="8" fill="accent"/>
  </Handle>
</Scene>

<Text>刻度 {n}</Text>`)
    await f.getByText('刻度 6',{exact:true}).waitFor()
    assert(await focused(el))
    await check(176)
    await page.keyboard.press('Escape')
  }finally{await page.mouse.up()}
  await f.getByText('刻度 2',{exact:true}).waitFor()
  await check(80)
  assert.deepEqual(await page.evaluate(()=>statusLog.events),[])
  await dial.press('ArrowRight')
  await check(104)
  const stamp=f.getByRole('button',{name:/^图章/})
  await center(stamp.locator('rect'),250,92)
  await stamp.press('Shift+ArrowLeft')
  await center(stamp.locator('rect'),240,92)
  assert.deepEqual(await page.evaluate(()=>statusLog.faults),[])
}
