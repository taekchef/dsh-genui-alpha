const assert=require('node:assert/strict')

exports.source=`@js
const [picked,choose]=useState("东")
const [point,save]=useState([150,45])
const handle=useDrag(point,{label:"途经点",onCommit:save})
const stops=[{站点:"起点",info:{distance:300}}]
const at=useInspect(stops,"站点")
const districts=["东","中","西"].map((name,i)=>({name,amount:i+1,xy:[i*100+5,5]}))
const area=useInspect(districts,"name",{pin:false})
function Zone({name,x,closed}) {
  const active=picked===name
  return <g label={name+"区"} selected={active} disabled={closed} onPress={()=>choose(name)} {...area.bind(name)}>
    <g transform={"translate("+x+" 5)"}>
      <rect width={90} height={50} rx={7} fill={active?"accent":"muted"} opacity={active ? .16 : .07}/>
      <text x={45} y={31} textAnchor="middle" fill={closed?"muted":active?"accent":"body"}>{name}区</text>
    </g>
  </g>
}
@end

<Scene viewBox="0 0 300 60" alt="可用分区">
  <g pointerEvents="none">
    <Zone name="东" x={5} closed={false}/>
    <Zone name="中" x={105} closed={true}/>
    <Zone name="西" x={205} closed={false}/>
  </g>
  <g pointer-events="none"><rect width="300" height="60" fill="transparent"/></g>
</Scene>

{"当前选择"+picked+"区"}

<Viewport pan zoom>
  <Scene viewBox="0 0 300 90" alt="路线预览">
    <line a={[35,45]} b={handle.point} stroke="accent" strokeWidth={2}/>
    <circle cx={point[0]} cy={point[1]} r={7} {...handle.bind} fill="accent"/>
    <circle cx={35} cy={45} r={13} fill="muted" {...at.bind("起点")}/>
    <Group label="恢复位置" onPress={()=>save([150,45])} pointerEvents="none">
      <text x={261} y={50} textAnchor="middle" fill="accent">恢复</text>
      <rect x={228} y={27} width={66} height={36} fill="transparent"/>
    </Group>
  </Scene>
</Viewport>

横坐标 {Math.round(point[0])} · {at.display?"离起点 "+at.display.info.distance+" 米":"查看起点"}

<Table data={districts} columns={["name","amount"]} inspect={area}/>`

exports.verifyRegions=async (page,f)=>{
  const button=name=>f.getByRole('button',{name})
  const east=button('东区'),west=button('西区'),closed=button('中区')
  const text=s=>f.getByText(s).waitFor()
  const center=async locator=>{
    const rect=await locator.boundingBox()
    return [rect.x+rect.width/2,rect.y+rect.height/2]
  }
  await f.getByRole('group',{name:'可用分区'}).waitFor()
  assert.equal(await east.getAttribute('aria-pressed'),'true')
  assert.equal(await closed.getAttribute('aria-disabled'),'true')
  assert.equal(await closed.getAttribute('tabindex'),null)
  await page.mouse.click(...await center(closed))
  await east.focus()
  await f.locator('tr.current').filter({hasText:'东'}).waitFor()
  await page.keyboard.press('Tab')
  assert(await west.evaluate(el=>el===document.activeElement && el.matches(':focus-visible')))
  await f.locator('tr.current').filter({hasText:'西'}).waitFor()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await text('当前选择西区')
  assert.equal(await west.getAttribute('aria-pressed'),'true')
  await east.press('Space')
  await text('当前选择东区')
  await west.locator('text').click()
  await text('当前选择西区')

  const cdp=await page.context().newCDPSession(page)
  try {
    const [x,y]=await center(east)
    const touch=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'?[{x,y}]:[]})
    await touch('touchStart')
    await touch('touchCancel')
    await touch('touchStart')
    await touch('touchEnd')
    await text('当前选择东区')
  } finally {await cdp.detach()}
  const presses=()=>page.evaluate(()=>statusLog.events.filter(e=>e.kind==='onPress'))
  const events=await presses()
  assert.equal(events.length,4)
  assert(events.every(e=>e.value===undefined))

  const inspect=button('站点 起点'),grip=button(/途经点/),restore=button('恢复位置')
  await inspect.focus()
  await text('离起点 300 米')
  await inspect.press('Enter')
  await f.locator('.inspect-item[aria-pressed=true]').waitFor()
  await grip.focus()
  await text('离起点 300 米')
  await grip.press('Shift+ArrowRight')
  await text('横坐标 160')
  const [x,y]=await center(grip),width=(await f.locator('.viewport .scene svg').boundingBox()).width
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+width/10,y,{steps:4})
  assert(Math.abs(Number(await f.locator('.scene line').getAttribute('x2'))-190)<1)
  await text('横坐标 190')
  await page.mouse.up()
  await text('横坐标 190')
  await f.locator('.vpWindow').press('+')
  await text('150%')
  await button('平移模式').click()
  await restore.waitFor({state:'detached'})
  assert.equal(await grip.count(),0)
  await f.locator('.viewport rect[fill="transparent"]').click()
  await button('退出平移').click()
  await f.getByRole('button',{name:'复位',exact:true}).click()
  assert.equal((await presses()).length,4)
  await restore.click()
  await text('横坐标 150')
}
