const assert=require('node:assert/strict')

exports.source=`@js
const [mode,choose]=useState(1)
const [limits,setLimits]=useState([45,50])
const [level,setLevel]=useState(0.6)
const [auto,toggle]=useState(false)
@end

<Select presentation="segments" label="显示范围" value={mode} onChange={choose} options={[
  {label:"最近 1 天",value:1},
  {label:"7 天",value:7,disabled:true},
  {label:"最近 30 天",value:30}
]}/>

<RangeSlider label="湿度区间" value={limits} min={0} max={100} unit="%" onChange={setLimits}/>

<NumberField label="采样间隔" value={level} min={0.2} max={1} step={0.1} unit="秒" onChange={setLevel}/>

<Switch label="自动调整" value={auto} onChange={toggle}/>

<Slider label="采样间隔" value={level} min={0.2} max={1} step={0.1} unit="秒" onChange={setLevel} disabled={auto}/>`

exports.exercise=async(page,f)=>{
  const group=f.getByRole('group',{name:'显示范围'})
  const labels=group.locator('.radio-line label')
  const widths=()=>labels.evaluateAll(ns=>ns.map(el=>el.getBoundingClientRect().width))
  const first=group.getByRole('radio',{name:'最近 1 天'})
  const last=group.getByRole('radio',{name:'最近 30 天'})
  const thumbs=f.locator('.duo-thumb')
  const centers=()=>thumbs.evaluateAll(ns=>ns.map(el=>{
    const r=el.getBoundingClientRect()
    return {x:r.x+r.width/2,y:r.y+r.height/2,size:r.width}
  }))
  const [a,b]=await centers()
  assert.equal(a.y,b.y)
  assert(b.x-a.x>a.size)
  const before=await widths()
  const plate=group.locator('.segment-chip')
  await plate.evaluate(el=>{
    el.dataset.original='yes'
    el.addEventListener('transitionrun',e=>{
      if(e.propertyName==='transform')el.dataset.moved='yes'
    })
  })
  const weights=()=>labels.evaluateAll(ns=>ns.map(el=>getComputedStyle(el.querySelector('span')).fontWeight))
  const originalWeights=await weights()
  await first.press('ArrowRight')
  await group.locator('.segment-chip[data-moved=yes][data-original=yes]').waitFor()
  assert(await last.evaluate(el=>el.checked&&el===document.activeElement))
  assert.deepEqual(await widths(),before)
  assert.deepEqual(await weights(),originalWeights)

  // Fit the actual labels, retain focus, then move once without animation.
  const fit=await group.locator('.radio-measure').evaluate(el=>Math.ceil(el.getBoundingClientRect().width))
  for(const [width,shape] of [[fit+20,'segments.fill'],[fit-20,'list'],[320,'segments']]){
    await page.setViewportSize({width,height:850})
    await f.locator('.radios.'+shape).waitFor()
    assert(await last.evaluate(el=>el.checked&&el===document.activeElement))
  }
  await page.emulateMedia({reducedMotion:'reduce'})
  try{
    await last.press('ArrowLeft')
    await plate.waitFor()
    assert(await plate.evaluate(el=>el.getAnimations().length===0&&
      Math.abs(el.getBoundingClientRect().left-el.parentElement.querySelector('label').getBoundingClientRect().left)<.1))
  }finally{await page.emulateMedia({reducedMotion:'no-preference'})}

  const [lo,hi]=await centers()
  assert(hi.x-lo.x<lo.size&&hi.y>lo.y&&Math.hypot(hi.x-lo.x,hi.y-lo.y)>=lo.size-1)
  await thumbs.first().press('End')
  await f.locator('.duo-thumb:first-child[aria-valuenow="50"]').waitFor()
  const [left,right]=await centers()
  assert(right.y-left.y>=left.size-1)
  await page.mouse.move(left.x,left.y)
  await page.mouse.down()
  await page.mouse.move(left.x-25,left.y)
  await f.locator('.duo-thumb:first-child:not([aria-valuenow="50"])').waitFor()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await f.locator('.duo-thumb:first-child[aria-valuenow="50"]').waitFor()

  const input=f.getByRole('spinbutton',{name:'采样间隔'})
  await input.fill('0.8')
  await input.press('ArrowUp')
  await f.locator('.slider input[aria-valuetext="0.9 秒"]').waitFor()
  await input.press('ArrowUp')
  await f.locator('.slider input[aria-valuetext="1 秒"]').waitFor()
  assert(await f.getByRole('button',{name:'增加采样间隔'}).isDisabled())
  await input.press('ArrowUp')
  await input.fill('0.23')
  await input.press('ArrowDown')
  await f.getByRole('alert').waitFor()
  await input.press('Escape')
  assert.equal(await input.inputValue(),'1')
  // A typed value may leave a limit. The next click should step from the
  // draft and dispatch just once, without sending a separate blur event.
  const count=()=>page.evaluate(()=>statusLog.events.length)
  const previous=await count()
  await input.fill('0.6')
  await f.getByRole('button',{name:'增加采样间隔'}).click()
  await f.locator('.slider input[aria-valuetext="0.7 秒"]').waitFor()
  assert.equal(await count(),previous+1)
  await input.press('ArrowDown')
  await f.locator('.slider input[aria-valuetext="0.6 秒"]').waitFor()
  await f.getByRole('switch').press('Space')
  await f.locator('.slider input:disabled').waitFor()
  await page.setViewportSize({width:664,height:850})
}
