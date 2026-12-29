const assert=require('node:assert/strict')
const {expect}=require('playwright/test')

exports.source=`@js
const [n,set]=useState(10)
const [turn,rotate]=useState(50)
const [a,moveA]=useState([36,128])
const [b,moveB]=useState([45,128])
const [c,moveC]=useState([256,128])
const [p,move]=useState([3,4])
const [linked,setLinked]=useState(3.125)
@end
<Scene viewBox="0 0 320 168" alt="直线、圆弧、坐标和三个自由位置">
  <line x1={32} x2={288} y1={32} y2={32} stroke="rule"/>
  <Handle label="进度" value={n} onChange={set} min={0} max={20} step={0.5} from={[32,32]} to={[288,32]}/>
  <path d="M160 78 A34 34 0 0 1 160 146" stroke="muted" fill="none"/>
  <Handle label="角度" value={turn} onChange={rotate} min={0} max={100} step={5} center={[160,112]} radius={34} angles={[-90,90]}>
    <rect x={-4} y={-4} width={8} height={8} fill="accent"/>
  </Handle>
  <Handle label="甲" value={a} onChange={moveA}/>
  <Handle label="乙" value={b} onChange={moveB}/>
  <Handle label="丙" value={c} onChange={moveC}><circle r={2} fill="accent"/></Handle>
  <rect x={64} y={60} width={70} height={80} stroke="rule" fill="none"/>
  <Handle label="坐标" value={p} onChange={move} min={[0,0]} max={[10,10]} from={[64,140]} to={[134,60]} step={0.5}/>
</Scene>

<Text>合计 {n*3} 元</Text>

<Text>横向 {p[0]} 米，纵向 {p[1]} 米</Text>

<Slider label="联动量" value={linked} onChange={setLinked} min={0} max={10} step={0.5}/>

<NumberField label="步进量" value={linked} onChange={setLinked} min={0} max={10} step={0.5}/>
`

exports.movingTrack=`@js
const [x,set]=useState(0)
const y=80-x*x/200
@end
<Scene alt="轨道随高度移动" viewBox="0 0 120 100">
  <Handle label="位置" value={x} onChange={set} min={0} max={100}
    from={[10,y]} to={[110,y]} origin={[10+x,y]}>
    <circle cx={10+x} cy={y} r={4} fill="accent"/>
  </Handle>
</Scene>

<Text>高度 {y}</Text>`

exports.exerciseTrack=async (page,f)=>{
  const box=await f.locator('.scene svg').boundingBox()
  const scale=box.width/120
  const at=(x,y)=>[box.x+x*scale,box.y+y*scale]
  const dot=f.locator('.scene circle[r="4"]')
  const check=async (x,y)=>{
    await f.getByText('高度 '+y,{exact:true}).waitFor()
    const b=await dot.boundingBox()
    const [cx,cy]=at(x,y)
    assert(Math.hypot(b.x+b.width/2-cx,b.y+b.height/2-cy)<1)
  }
  await check(10,80)
  for(const cancel of [true,false]){
    await page.mouse.move(...at(10,80))
    await page.mouse.down()
    await page.mouse.move(...at(50,80),{steps:4})
    await check(50,72)
    await page.mouse.move(...at(90,80),{steps:4})
    await check(90,48)
    assert.equal(await page.evaluate(()=>statusLog.events.length),0)
    if(cancel)await page.keyboard.press('Escape')
    await page.mouse.up()
    if(cancel)await check(10,80)
  }
  await page.waitForFunction(()=>statusLog.events.length===1)
  assert.equal(await page.evaluate(()=>statusLog.events[0].value),80)
  await check(90,48)
}

exports.exercise=async (page,f)=>{
  const svg=f.locator('.scene svg')
  const box=await svg.boundingBox()
  const scale=box.width/320
  const at=(x,y)=>[box.x+x*scale,box.y+y*scale]
  const mouse=page.mouse
  const label=name=>f.getByRole('slider',{name})
  const value=(name,n)=>f.locator('[role=slider][aria-label="'+name+'"][aria-valuenow="'+n+'"]').waitFor()
  const total=n=>f.getByText('合计 '+n+' 元',{exact:true}).waitFor()
  const events=()=>page.evaluate(()=>statusLog.events.map(e=>e.value))
  const line=label('进度'),arc=label('角度')
  await value('进度',10)
  const hint=f.locator('.gesture-hint')
  assert.equal(await hint.isVisible(),false)
  await expect(line).toHaveAccessibleDescription(/方向键微调/)
  const initialHeight=(await f.locator('.scene').boundingBox()).height
  const marker=svg.locator('circle[data-direct]').first()
  await marker.evaluate(el=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  assert(Math.abs((await marker.evaluate(e=>e.getBoundingClientRect().width))-14)<1)
  assert.deepEqual(await marker.evaluate(e=>{
    const style=getComputedStyle(e)
    return [style.strokeWidth,style.fill,style.stroke!=='none']
  }),['2.5px','none',true])
  assert.equal(await svg.locator('circle.handle-mark[r="2"]').count(),0)
  assert(Math.abs((await line.evaluate(e=>e.getBoundingClientRect().width))-44)<1)
  assert.equal(await line.getAttribute('aria-valuemin'),'0')
  assert.equal(await line.getAttribute('aria-valuemax'),'20')
  // Start off-centre, reach exactly zero, and cancel after the formula preview.
  const offset=8
  const move=x=>mouse.move(at(x,32)[0]+offset,at(x,32)[1],{steps:5})
  await move(160)
  await mouse.down()
  await move(32)
  await total(0)
  await value('进度',0)
  assert.equal(await hint.isVisible(),false)
  assert.equal((await f.locator('.scene').boundingBox()).height,initialHeight)
  assert.deepEqual(await events(),[])
  await page.keyboard.press('Escape')
  await mouse.up()
  await total(30)
  await value('进度',10)
  assert.deepEqual(await events(),[])
  await move(160)
  await mouse.down()
  await move(224)
  await total(45)
  await mouse.up()
  await page.waitForFunction(()=>statusLog.events.length===1)
  assert.deepEqual(await events(),[15])
  await line.press('ArrowUp')
  await value('进度',15.5)
  assert.equal(await hint.isVisible(),false)
  await line.press('Shift+ArrowLeft')
  await value('进度',10.5)
  await line.press('Home')
  await total(0)
  await line.press('End')
  await total(60)
  // A placed point projects onto the arc. Keyboard edits keep the same focus.
  await arc.press('Enter')
  await f.getByText(/已选中角度/).waitFor()
  await hint.getByText(/方向键微调/).waitFor()
  await expect(arc).toHaveAccessibleDescription(/按住 Shift 加速。$/)
  await mouse.click(...at(160,78))
  await value('角度',0)
  await arc.press('ArrowRight')
  await value('角度',5)
  assert(await arc.evaluate(el=>el===document.activeElement))
  assert.deepEqual(await events(),[15,15.5,10.5,0,20,0,5])
  // The second target's invisible padding overlaps the first one's centre.
  await mouse.click(...at(36,128))
  await f.getByText(/已选中甲/).waitFor()
  await page.keyboard.press('Escape')
  await mouse.click(...at(45,128))
  await f.getByText(/已选中乙/).waitFor()
  await page.keyboard.press('Escape')
  // A small custom shape needs a full touch area and just one keyboard stop.
  const small=f.getByRole('button',{name:/^丙/})
  assert(Math.abs((await small.boundingBox()).width-44)<1)
  assert.equal(await svg.locator('[tabindex="0"]').count(),6)
  const [x,y]=at(256,128)
  const cdp=await page.context().newCDPSession(page)
  try{
    const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,
      touchPoints:dx===undefined?[]:[{x:x+15+dx,y}]})
    await touch('touchStart',0)
    await touch('touchMove',-30)
    await touch('touchCancel')
    await f.getByRole('button',{name:/^丙\s+256，128/}).waitFor()
    assert.equal((await events()).length,7)
    await touch('touchStart',0)
    await touch('touchMove',-30)
    await touch('touchEnd')
    await page.waitForFunction(()=>statusLog.events.length===8)
    const [px,py]=(await events()).at(-1)
    assert(Math.abs(px-(256-30/scale))<1 && Math.abs(py-128)<1)
  }finally{await cdp.detach()}
  // The next tick is still inside the expanded area of the selected handle.
  await line.press('Space')
  await f.getByText(/已选中进度/).waitFor()
  await mouse.click(...at(281,32))
  await value('进度',19.5)
  await total(58.5)
  // The y axis runs upwards in metres and downwards in the SVG.
  const position=(x,y)=>f.getByRole('button',{name:'坐标 '+x+'，'+y})
  const metres=(x,y)=>f.getByText('横向 '+x+' 米，纵向 '+y+' 米',{exact:true}).waitFor()
  const before=await position(3,4).boundingBox()
  await position(3,4).press('ArrowUp')
  await metres(3,4.5)
  const after=await position(3,4.5).boundingBox()
  const centerY=box=>box.y+box.height/2
  assert(Math.abs(centerY(before)-centerY(after)-4*scale)<1)
  await position(3,4.5).press('Shift+ArrowLeft')
  await metres(0,4.5)
  await position(0,4.5).press('Space')
  await mouse.click(...at(138,69))
  await metres(10,9)
  await mouse.move(...at(134,68))
  await mouse.down()
  await mouse.move(...at(54,151),{steps:4})
  await metres(0,0)
  assert.deepEqual((await events()).slice(-3),[[3,4.5],[0,4.5],[10,9]])
  await mouse.up()
  await page.waitForFunction(()=>statusLog.events.length===13)
  assert.deepEqual((await events()).at(-1),[0,0])
  const spin=f.getByRole('spinbutton',{name:'步进量'})
  const slider=f.getByRole('slider',{name:'联动量'})
  assert.equal(await spin.inputValue(),'3.125')
  await slider.focus()
  await page.keyboard.down('ArrowRight')
  await page.keyboard.press('Escape')
  await page.keyboard.up('ArrowRight')
  assert.equal(await spin.inputValue(),'3.125')
  assert.equal((await events()).length,13)
  await spin.press('ArrowUp')
  await page.waitForFunction(()=>statusLog.events.length===14)
  assert.equal((await events()).at(-1),3.5)
  await spin.press('ArrowDown')
  await page.waitForFunction(()=>statusLog.events.length===15)
  assert.equal((await events()).at(-1),3)
  const object=await small.boundingBox()
  await mouse.move(object.x+22,object.y+22)
  await mouse.down()
  await mouse.move(object.x+34,object.y+22,{steps:4})
  await mouse.up()
  const ring=()=>small.evaluate(el=>el===document.activeElement&&getComputedStyle(el).outlineStyle)
  assert.equal(await ring(),'none')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await ring(),'solid')
}
