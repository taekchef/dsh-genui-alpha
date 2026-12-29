const assert=require('node:assert/strict')

exports.source=`@js
const [p,save]=useState([120,60])
const [open,show]=useState(true)
const [n,update]=useState(0)
const grip=useDrag(p,{label:"端点",onCommit:save})
@end

<Viewport zoom={open}>
  <Scene viewBox="0 0 240 120" alt="可缩放的路线">
    <g label="出发" onPress={()=>update(v=>v+1)}>
      <rect x={16} y={46} width={48} height={28} rx={5} fill="accent" opacity={.12}/>
      <text x={40} y={65} textAnchor="middle" fontSize={12} fill="accent">出发</text>
    </g>
    <g label="货物" drag="箱">
      <rect x={154} y={48} width={34} height={24} fill="muted" opacity={.12}/>
      <text x={171} y={65} textAnchor="middle" fontSize={12}>货物</text>
    </g>
    <Line a={[64,60]} b={grip.point} stroke="accent"/>
    <circle cx={p[0]} cy={p[1]} r={6} fill="accent" {...grip.bind}/>
  </Scene>
</Viewport>

位置 {Math.round(p[0])}，出发 {n} 次

<Switch label="支持缩放" value={open} onChange={show}/>

<Box label="仓库" onDrop={()=>update(v=>v+10)}>仓库</Box>`

exports.verifyViewport=async(page,f)=>{
  const area=f.locator('.vpWindow'),svg=area.locator('svg'),hint=area.locator('.gesture-hint')
  const button=name=>f.getByRole('button',{name,exact:true})
  const scale=async n=>{
    await f.getByText(n+'%',{exact:true}).waitFor()
    await svg.evaluate(async el=>{
      await Promise.allSettled(el.getAnimations().map(a=>a.finished))
    })
  }
  const pos=async()=>{
    const {x,y,width,height}=await svg.boundingBox()
    return {x:x+width/2,y:y+height/2}
  }
  const center=await pos()
  const spot=async control=>{
    const {x,y,width,height}=await control.boundingBox()
    return [x+width/2-center.x,y+height/2-center.y]
  }
  const expectPan=async(dx,dy)=>{
    const p=await pos()
    assert(Math.abs(p.x-center.x-dx)<2&&Math.abs(p.y-center.y-dy)<2,'unexpected camera '+JSON.stringify({p,center,dx,dy}))
  }
  const reset=async()=>{
    await button('复位').click()
    await scale(100)
  }
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,...coords)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:coords.map(([x,y],i)=>
    ({id:i+1,x:Math.round(center.x+x),y:Math.round(center.y+y)}))})
  const css=await page.addStyleTag({content:'body{padding-bottom:900px}'})
  try{
    // No tool activation. Both horizontal and vertical spreads must zoom
    // without moving the host page or sending a data event.
    await touch('touchStart',[-115,-50],[-15,-50])
    await touch('touchMove',[-165,-50],[35,-50])
    await scale(200)
    await expectPan(65,50)
    await touch('touchEnd')
    await area.locator('.grip').waitFor()
    await scale(200)
    await reset()
    await touch('touchStart',[80,-40],[80,40])
    await touch('touchMove',[80,-80],[80,80])
    await scale(200)
    await expectPan(-80,0)
    await touch('touchCancel')
    await scale(100)
    await expectPan(0,0)
    // First contact on an editable point. A second contact takes over and
    // releases the previous edit, even when the grip owned pointer capture.
    const shift=Math.round((await svg.boundingBox()).width/24)
    await touch('touchStart',[0,0])
    await touch('touchMove',[shift,0])
    await f.getByText('位置 130，出发 0 次').waitFor()
    await touch('touchStart',[shift,0],[shift+100,0])
    await touch('touchMove',[shift-50,0],[shift+150,0])
    await scale(200)
    await f.getByText('位置 120，出发 0 次').waitFor()
    await touch('touchEnd')
    await area.locator('.grip').waitFor()
    await reset()
    await f.getByText('位置 120，出发 0 次').waitFor()
    for(const name of ['出发','货物']){
      const [x,y]=await spot(button(name)),dx=Math.sign(x)*50
      await touch('touchStart',[x,y],[x-dx*2,y])
      await touch('touchMove',[x+dx,y],[x-dx*3,y])
      await scale(200)
      await touch('touchEnd')
      await button(name).waitFor()
      await reset()
    }
    assert.equal(await button('货物').getAttribute('aria-pressed'),'false')
    assert.equal(await page.evaluate(()=>window.scrollY),0)
    assert.equal(await page.evaluate(()=>statusLog.events.filter(e=>['onCommit','onDrop','onPress'].includes(e.kind)).length),0)
    // Zooming alone must not add tools below the drawing or steal edits.
    const height=async()=>(await f.locator('.viewport').boundingBox()).height
    const initialHeight=await height()
    assert.equal(initialHeight,(await area.boundingBox()).height)
    assert.equal(await hint.isVisible(),false)
    await page.mouse.dblclick(center.x+96,center.y-66)
    await scale(200)
    await expectPan(-96,66)
    await page.mouse.dblclick(center.x+96,center.y-66)
    await scale(100)
    await expectPan(0,0)
    for(let i=0;i<2;i++){
      await touch('touchStart',[-82,-53])
      await touch('touchEnd')
    }
    await scale(200)
    await expectPan(82,53)
    // A grip keeps a 44px minimum without swallowing a background drag.
    const dot=await area.locator('circle:not(.grip)').boundingBox()
    assert(Math.abs((await area.locator('.grip').boundingBox()).width-Math.max(44,dot.width))<1)
    await touch('touchStart',[80,0])
    await touch('touchMove',[119,-19])
    await touch('touchEnd')
    await expectPan(121,34)
    await reset()
    // Ordinary wheel movement is the reader's. Ctrl+wheel pinches use
    // the pointer's position even if the camera is already off-center.
    const wheel=(deltaY,ctrlKey)=>area.evaluate((n,[x,y,dy,ctrl])=>{
      const s=n.querySelector('svg'),v=n.querySelector('.scene-plane').getBoundingClientRect()
      const e=new WheelEvent('wheel',{clientX:v.left+v.width/2+x,clientY:v.top+v.height/2+y,
        deltaY:dy,ctrlKey:ctrl,bubbles:true,cancelable:true})
      return s.dispatchEvent(e)
    },[88,-57,deltaY,ctrlKey])
    assert.equal(await wheel(50,false),true)
    await scale(100)
    assert.equal(await wheel(-100*Math.log(2),true),false)
    await scale(200)
    await expectPan(-88,57)
    await wheel(100*Math.log(2/1.5),true)
    await scale(150)
    await expectPan(-44,28.5)
    await reset()
    await button('放大').click()
    await scale(200)
    assert.equal(await height(),initialHeight)
    await page.mouse.move(center.x-60,center.y-55)
    await page.mouse.down()
    await page.mouse.move(center.x-26,center.y-70,{steps:4})
    await page.mouse.up()
    await expectPan(34,-15)
    await area.locator('.grip').click()
    await area.locator('.grip[aria-pressed=true]').waitFor()
    await area.locator('.grip').press('Escape')
    await expectPan(34,-15)
    await button('平移模式').click()
    await button('向右查看').click()
    await expectPan(-11,-15)
    await reset()
    await expectPan(0,0)
    assert.equal(await height(),initialHeight)
    await touch('touchStart',[-90,0],[-10,0])
    await touch('touchMove',[-110,0],[50,0])
    await scale(200)
    await expectPan(70,0)
    await touch('touchEnd')
    await button('平移模式').press('Enter')
    await area.locator('.grip').waitFor({state:'detached'})
    await touch('touchStart',[0,0])
    await touch('touchMove',[35,-40])
    await expectPan(105,-40)
    await touch('touchCancel')
    await expectPan(70,0)
    await touch('touchStart',[0,0])
    await touch('touchMove',[20,-35])
    await touch('touchEnd')
    await expectPan(90,-35)
    assert.equal(await page.evaluate(()=>window.scrollY),0)
    assert.equal(await page.evaluate(()=>statusLog.events.filter(e=>e.kind==='onCommit'||e.kind==='onPress').length),0)
    await touch('touchStart',[0,0])
    await touch('touchMove',[-40,10])
    await expectPan(50,-25)
    await area.press('Escape')
    await touch('touchEnd')
    await button('平移模式').waitFor()
    await expectPan(90,-35)
    await area.locator('.grip').press('Shift+ArrowRight')
    await f.getByText('位置 130，出发 0 次').waitFor()
    await expectPan(90,-35)
    assert.equal(await height(),initialHeight)
    await area.locator('.grip').press('Enter')
    await hint.getByText(/方向键微调/).waitFor()
    const help=await hint.boundingBox()
    assert(help.x>=0&&help.width<=(await area.boundingBox()).width&&help.y>center.y)
    await area.locator('.grip').press('Escape')
    assert.equal(await height(),initialHeight)
    await area.press('ArrowRight')
    await expectPan(45,-35)
    await area.press('Home')
    await scale(100)
    await expectPan(0,0)
    await button('出发').click()
    await f.getByText('位置 130，出发 1 次').waitFor()
    await area.press('=')
    await scale(150)
    await f.getByRole('switch').click()
    await f.locator('.vpTools').waitFor({state:'detached'})
    await expectPan(0,0)
    await f.getByRole('switch').click()
    await scale(100)
    // Direct pinch is transient. No additional mode change before touching
    // the now enlarged object. Its commit uses the drawing's own units.
    await touch('touchStart',[-50,-50],[50,-50])
    await touch('touchMove',[-100,-50],[100,-50])
    await scale(200)
    await touch('touchEnd')
    const [x,y]=await spot(area.locator('.grip')),width=(await svg.boundingBox()).width
    await touch('touchStart',[x,y])
    await touch('touchMove',[x+width/24,y])
    await touch('touchEnd')
    await f.getByText('位置 140，出发 1 次').waitFor()
    await reset()
    await touch('touchStart',await spot(button('货物')))
    await touch('touchEnd')
    await f.locator('[data-pick][aria-pressed=true]').waitFor()
    await touch('touchStart',await spot(button('仓库')))
    await touch('touchEnd')
    await f.getByText('位置 140，出发 11 次').waitFor()
    // A two-click placement uses the empty space that normally pans.
    await area.press('+')
    await scale(150)
    await button('出发').click()
    await f.getByText('位置 140，出发 12 次').waitFor()
    await area.locator('.grip').click()
    await area.locator('.grip[aria-pressed=true]').waitFor()
    await page.mouse.click(center.x,center.y)
    await f.getByText('位置 120，出发 12 次').waitFor()
    await expectPan(0,0)
    await reset()
    // The outer chat still owns single-finger scrolling after a pinch.
    // Exercise momentum last so the compositor cannot move the test's
    // coordinate origin after a synchronous scrollTo(0,0).
    assert.equal(await page.evaluate(()=>window.scrollY),0)
    await touch('touchStart',[100,70])
    for(const y of [50,20,-10,-50])await touch('touchMove',[100,y])
    await page.waitForFunction(()=>window.scrollY>0)
    await touch('touchCancel')
    await scale(100)
  }finally{
    await cdp.detach()
    await css.evaluate(node=>node.remove())
    await page.evaluate(()=>window.scrollTo(0,0))
  }
}
