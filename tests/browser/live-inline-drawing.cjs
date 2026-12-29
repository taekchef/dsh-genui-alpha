const assert=require('node:assert/strict')

exports.source=`@js
const [p,move]=useState([300,92])
const d=useDrag(p,{label:"投影",onCommit:move})
@end
<svg aria-label="标注" viewBox="0 0 800 240">
  <rect x="14" y="5" width="97" height="30" rx="4" fill="soft"/>
  <g font-size="12px" text-anchor="middle">
    <text x="62" y="24">狭窄的图例</text>
    <text x="400" y="57">较宽的区域</text>
    <text x="718" y="35" adaptive={false}>固定</text>
    <text x="110" y="208" text-anchor="start">09:00</text>
    <text x="400" y="208">12:00</text>
    <text x="760" y="208" text-anchor="end">16:00</text>
  </g>
  <ellipse {...d.bind} rx="38px" ry="18px" fill="accent"/>
  <line a={d.point} b={[398,164]} stroke="accent"/>
</svg>

<Text>横坐标 {p[0]}</Text>

<Scene alt="稠密的轮廓" viewBox="0 0 800 180">
  {Array.from({length:340},(_,i)=><line key={i} x1={i*2} y1="90" x2={i*2} y2="100" stroke="rule"/>)}
  <text x="36" y="60" fontSize={12}>起点</text>
  <text x="576" y="60" fontSize={12}>终点</text>
</Scene>

<Scene alt="稠密的标注" viewBox="0 0 800 300">
  {Array.from({length:150},(_,i)=><text key={i} x={20+i%15*50} y={20+Math.floor(i/15)*28} fontSize={11}>{i+1}</text>)}
</Scene>`

exports.exercise=async(page,f)=>{
  const svg=f.locator('svg[aria-label="标注"]')
  for(const width of [329,680,329]){
    await page.setViewportSize({width,height:800})
    const result=await svg.evaluate(async el=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      return [...el.querySelectorAll('text')].map(t=>{
        const b=t.getBoundingClientRect(),m=t.getScreenCTM()
        return {size:parseFloat(getComputedStyle(t).fontSize)*m.d,top:b.top,raw:t.hasAttribute('style')}
      })
    })
    const [legend,title,fixed,...ticks]=result
    assert(title.size>11.9)
    if(width===329)assert(title.size>legend.size && legend.size>fixed.size)
    assert(!fixed.raw)
    assert(ticks.every(t=>t.size>=11.9 && t.size===ticks[0].size && Math.abs(t.top-ticks[0].top)<.5))
    const size=await f.locator('svg[aria-label="稠密的轮廓"] text').first().evaluate(t=>parseFloat(getComputedStyle(t).fontSize)*t.getCTM().d)
    assert(size>11.9)
    assert.equal(await f.locator('.zoomable svg[aria-label="稠密的标注"]').count(),1)
  }
  const grip=svg.locator('ellipse[data-drag]')
  await grip.press('ArrowRight')
  await f.getByText('横坐标 301').waitFor()
  const dot=svg.locator('ellipse:not([data-drag])')
  const box=await dot.boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x+box.width/2+45,box.y+box.height/2+15,{steps:5})
  const x=Number(await dot.getAttribute('cx'))
  assert(x>350)
  assert.equal(Number(await svg.locator('line').getAttribute('x1')),x)
  await page.mouse.up()
  await page.waitForFunction(()=>statusLog.events.length>=2)
  assert.equal((await page.evaluate(()=>statusLog.events.at(-1).value))[0],x)
}
