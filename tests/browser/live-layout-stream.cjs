const assert=require('node:assert/strict')

const parts=[`@js
const [on,setOn]=useState(false)
const [progress,setProgress]=useState(25)
@end

<Surface>
  <Box>
    <Theme accent="teal">
      <Stack>
        <Heading>阅读计划</Heading>
`,`        <Slider label="进度" value={progress} onChange={setProgress}/>
`,`        <Switch label="同步" value={on} onChange={setOn}/>
`,`        <Row><Text>日历</Text><Press onPress={()=>setOn(false)}>暂停</Press><Press onPress={()=>setOn(true)}>开始</Press></Row>
`,`        <Row>
          <Text>通知</Text><Press onPress={()=>setOn(true)}>接受</Press><Press onPress={()=>setOn(false)}>忽略</Press>
        </Row>
`,`        <Text>{on?"已开启":"已暂停"} {progress}%</Text>
      </Stack>
    </Theme>
  </Box>
</Surface>

<Theme accent="blue">
  <Press onPress={()=>setOn(!on)}>切换</Press>
`,`</Theme>

<Text>更新完成</Text>`]

exports.source=parts.join('')

async function stream(page,chunks){
  await page.evaluate(source=>setSource(source,'open'),chunks[0])
  let i=1
  return ()=>{
    const chunk=chunks[i++]
    return page.evaluate(([chunk,phase])=>appendSource(chunk,phase),
      [chunk,i===chunks.length?'closed':'open'])
  }
}

// Check the original DOM object, not just a query for its replacement.
async function watch(locator){
  const el=await locator.elementHandle()
  const bounds=await el.boundingBox()
  return async()=>{
    assert(await el.evaluate(node=>node.isConnected && document.activeElement===node))
    assert.deepEqual(await el.boundingBox(),bounds)
  }
}

async function horizontal(page,f,width){
  const next=await stream(page,[`@js
const [n,set]=useState(25)
@end

<Row>
  <Press onPress={()=>set(n+1)}>前进</Press>
`,`  <Press onPress={()=>set(0)}><Text size={30}>重置</Text></Press>
`,`</Row>

<Grid columns={2}>
  <Surface>
    <Stack>
      <Slider label="进度" value={n} onChange={set}/>
`,`      <Text>读到 {n}</Text>
    </Stack>
  </Surface>
  <Theme accent="teal">
    <Switch label="完成" value={n===100} onChange={v=>set(v?100:0)}/>
`,`  </Theme>
</Grid>

<Grid columns={2} min={110}>
  <Press onPress={()=>set(2)}>跳到第二页</Press>
`,`  <Stack><Heading>当前页</Heading><Text>第 {n} 页</Text></Stack>
</Grid>`])
  const first=f.getByRole('button',{name:'前进'})
  await first.click()
  const sameButton=await watch(first)
  await next()
  await f.getByRole('button',{name:'重置'}).waitFor()
  await sameButton()
  await next()
  const slider=f.getByRole('slider')
  assert.equal(await slider.inputValue(),'26')
  await sameButton()
  await slider.press('End')
  const sameSlider=await watch(slider)
  await next()
  const toggle=f.getByRole('switch',{checked:true})
  await toggle.waitFor()
  await sameSlider()
  const a=await slider.boundingBox(), b=await toggle.boundingBox()
  if(width===664)assert(b.x>a.x+a.width)
  else assert(b.y>a.y+a.height)
  await next()
  const jump=f.getByRole('button',{name:'跳到第二页'})
  await jump.click()
  await f.getByText('读到 2').waitFor()
  const sameJump=await watch(jump)
  await next()
  await f.getByText('第 2 页').waitFor()
  await sameJump()
  assert.deepEqual(await page.evaluate(()=>statusLog.faults),[])
}

exports.exercise=async(page,f)=>{
  const title=f.getByRole('heading',{name:'阅读计划'})
  const slider=f.getByRole('slider')
  const toggle=f.getByRole('switch')
  const waitOn=on=>f.getByRole('switch',{checked:on}).waitFor()
  const pause=f.getByRole('button',{name:'暂停'})
  const change=f.getByRole('button',{name:'切换'})
  for(const width of [320,664]){
    await page.setViewportSize({width,height:850})
    const next=await stream(page,parts)
    const headingBounds=await title.boundingBox()
    await next()
    // Stream a sibling while the native range input owns a live drag.
    // Let the iframe grow past the heading before sending pointer input.
    await slider.hover()
    const track=await slider.boundingBox()
    const y=track.y+track.height/2
    await page.mouse.down()
    try{
      assert(Number(await slider.inputValue())>40)
      const sameSlider=await watch(slider)
      await next()
      await toggle.waitFor()
      await sameSlider()
      await page.mouse.move(track.x+track.width-1,y)
    }finally{await page.mouse.up()}
    assert.equal(await slider.inputValue(),'100')
    await toggle.click()
    await waitOn(true)
    const sameSwitch=await watch(toggle)
    await next()
    await pause.waitFor()
    await sameSwitch()
    await waitOn(true)
    await pause.click()
    await waitOn(false)
    const sameRow=await watch(pause)
    await next()
    await f.getByRole('button',{name:'接受'}).waitFor()
    await sameRow()
    await next()
    await change.waitFor()
    await sameRow()
    await change.click()
    await f.getByText('已开启 100%').waitFor()
    const sameTheme=await watch(change)
    await next()
    await f.getByText('更新完成').waitFor()
    await sameTheme()
    assert.deepEqual(await title.boundingBox(),headingBounds)
    await waitOn(true)
    await change.press('Space')
    await f.getByText('已暂停').waitFor()
    assert.deepEqual(await page.evaluate(()=>statusLog.faults),[])
    await horizontal(page,f,width)
  }
}
