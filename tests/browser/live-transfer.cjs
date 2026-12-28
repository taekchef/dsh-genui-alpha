const assert=require('node:assert/strict')

exports.source=`@js
const [moves,save]=useState([])
const [note,show]=useState("")
function receive(name){
  return id=>save(prev=>prev.concat(name+(typeof id==="number"?"数字":"文字")+id))
}
function Tile(){
  return <Box drag={0} onDrop={receive("小船")} label="小船" fill="surface" pad="sm" radius="sm">
    <Row justify="between"><Text>小船</Text><Press onPress={()=>show("一艘小船")}>说明</Press></Row>
  </Box>
}
@end

<Surface tone="subtle" label="岸边" onDrop={receive("岸边")}>
  <Text>岸边</Text>
  <Tile/>
</Surface>

<Scene viewBox="0 0 320 80" alt="码头">
  <g transform="translate(4 5)" drag="0" label="帆船">
    <rect width="90" height="70" rx="6" fill="accent" opacity="0.16"/>
    <text x="45" y="40" textAnchor="middle">帆船</text>
  </g>
  <g label="停靠" onDrop={receive("停靠")}>
    <rect x="114" y="5" width="90" height="70" rx="6" fill="accent" opacity="0.12"/>
    <text x="159" y="45" textAnchor="middle">停靠</text>
  </g>
  <g label="维修" disabled onDrop={receive("维修")}>
    <rect x="224" y="5" width="90" height="70" rx="6" fill="muted" opacity="0.12"/>
    <text x="269" y="45" textAnchor="middle">维修</text>
  </g>
</Scene>

<Text>{"记录 "+moves.length+" "+(moves[moves.length-1]||"")}</Text>

<Box><Text>{note}</Text></Box>`

exports.verifyTransfer=async (page,f)=>{
  const button=name=>f.getByRole('button',{name,exact:true})
  const ship=button('小船'),sail=button('帆船'),dock=button('停靠'),closed=button('维修')
  const shore=button('岸边'), dockText=dock.locator('text'),sailText=sail.locator('text')
  const shipText=ship.getByText('小船',{exact:true}), shoreText=shore.getByText('岸边',{exact:true})
  const center=async el=>{
    const {x,y,width,height}=await el.boundingBox()
    return [x+width/2,y+height/2]
  }
  const drag=async (from,to)=>{
    await page.mouse.move(...await center(from))
    await page.mouse.down()
    await page.mouse.move(...await center(to),{steps:6})
    await f.locator('.transfer-preview').waitFor()
  }
  const result=s=>f.getByText(s,{exact:true}).waitFor()
  const count=()=>page.evaluate(()=>statusLog.events.filter(x=>x.kind==='onDrop').length)
  const picked=()=>f.locator('[data-pick][aria-pressed=true]').count()

  await button('说明').click()
  await result('一艘小船')
  assert.equal(await picked(),0)
  await drag(shipText,dockText)
  assert.equal(await count(),0)
  assert(await dock.evaluate(el=>el.hasAttribute('data-drop-target')))
  await page.mouse.up()
  await result('记录 1 停靠数字0')
  await drag(sailText,shoreText)
  await page.mouse.up()
  await result('记录 2 岸边文字0')
  assert.equal(await picked(),0)

  await drag(shipText,closed)
  assert.equal(await f.locator('[data-drop-target]').count(),0)
  await page.mouse.up()
  await drag(shipText,dockText)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await f.locator('.transfer-preview').count(),0)
  assert.equal(await count(),2)
  assert.equal(await picked(),0)

  await ship.press('Space')
  assert.equal(await picked(),1)
  await dock.press('Enter')
  await result('记录 3 停靠数字0')
  await sailText.click()
  await shoreText.click()
  await result('记录 4 岸边文字0')
  await shipText.click()
  assert.equal(await picked(),1)
  await shipText.click()
  assert.equal(await picked(),0)
  assert.equal(await count(),4)

  const cdp=await page.context().newCDPSession(page)
  try{
    const touch=async (type,el)=>{
      const [x,y]=el?await center(el):[]
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:el?[{x,y}]:[]})
    }
    await touch('touchStart',sailText)
    await touch('touchMove',shoreText)
    await touch('touchCancel')
    assert.equal(await count(),4)
    await touch('touchStart',sailText)
    await touch('touchMove',shoreText)
    await touch('touchEnd')
    await result('记录 5 岸边文字0')
    await touch('touchStart',shipText)
    await touch('touchMove',dockText)
    await touch('touchEnd')
    await result('记录 6 停靠数字0')
    await touch('touchStart',sailText)
    await touch('touchEnd')
    await f.locator('g[data-pick][aria-pressed=true]').waitFor()
    await touch('touchStart',shipText)
    await touch('touchEnd')
    await result('记录 7 小船文字0')
  }finally{await cdp.detach()}
  await shipText.click()
  await ship.evaluate(el=>el.hidden=true)
  await dockText.click()
  assert.equal(await picked(),0)
  const events=await page.evaluate(()=>statusLog.events.filter(x=>x.kind==='onDrop'))
  assert.equal(events.length,7)
  assert(events.every(e=>/^n\d+$/.test(e.value)))
}
