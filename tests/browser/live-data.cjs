const assert=require('node:assert/strict')

exports.source=`@js
const rows=Array.from({length:107},(_,i)=>({
  站点:'S'+String(i+1).padStart(3,'0'),读数:i+1,前日记录:i,上周同期:i+2,最高读数:i+5,最低读数:i-1,样本数量:20
}))
const at=useInspect(rows,'站点')
@end

<LineChart data={rows} x="站点" y={["读数"]} inspect={at}/>

<Table title="监测站" data={rows} columns={["站点","读数","前日记录","上周同期","最高读数","最低读数","样本数量"]} inspect={at} sortable/>`

exports.exercise=async(page,f)=>{
  const by=s=>f.locator(s)
  const chart=by('.chart'),viewport=by('.table-scroll')
  const first=by('tbody tr:first-child td:first-child')
  const tip=key=>by('.chart-tip strong').filter({hasText:key}).waitFor()
  const pin=key=>by('tr.pin').filter({hasText:key}).waitFor()
  const head=by('th button').nth(1)
  const visible=()=>viewport.evaluate(el=>{
    const tr=el.querySelector('tr.pin').getBoundingClientRect()
    return tr.top>=el.querySelector('thead').getBoundingClientRect().top+el.querySelector('thead').offsetHeight-1&&
      tr.bottom<=el.getBoundingClientRect().bottom+1
  })
  await chart.press('End')
  await tip('S107')
  await page.waitForFunction(()=>statusLog.frames.length>1)
  assert.equal(await first.innerText(),'S001')
  await chart.press('Enter')
  await pin('S107')
  assert(await visible())
  const current=by('tr.pin td:first-child')
  assert.equal(await current.evaluate(el=>getComputedStyle(el).boxShadow),'none')
  assert.equal(await current.locator('button').getAttribute('aria-pressed'),'true')
  await head.click()
  assert.equal(await first.innerText(),'S101')
  await head.click()
  assert.equal(await first.innerText(),'S107')
  await head.click()
  assert.equal(await first.innerText(),'S101')
  assert.equal(await by('th[aria-sort]').count(),0)
  // Click straight through an ordinary pinned tooltip to pick another point.
  const box=await by('.chart-tip.fixed').boundingBox()
  await page.mouse.click(box.x+8,box.y+box.height-8)
  await by('tr.pin').filter({hasNotText:'S107'}).waitFor()
  assert.equal(await first.innerText(),'S001')
  await first.locator('button').press('ArrowDown')
  assert.equal(await by('td button:focus').innerText(),'S002')
  assert.notEqual(await by('td button:focus-visible').evaluate(el=>getComputedStyle(el).outlineStyle),'none')
  await by('td button:focus').press('Escape')
  await by('tr.pin').waitFor({state:'detached'})
  await page.setViewportSize({width:320,height:850})
  await by('.table-scroll[data-freeze]').waitFor()
  await viewport.evaluate(el=>{el.scrollLeft=el.scrollWidth;el.scrollTop=200})
  await by('.table-scroll[data-left]:not([data-right])').waitFor()
  const frame=await viewport.boundingBox()
  assert(Math.abs((await first.boundingBox()).x-frame.x)<1)
  assert(Math.abs((await by('th').first().boundingBox()).y-frame.y)<1)
  await chart.scrollIntoViewIfNeeded()
  const cdp=await page.context().newCDPSession(page)
  // Leave a scrollable stretch of conversation below this short frame.
  const css=await page.addStyleTag({content:'body{padding-bottom:900px}'})
  const rect=await chart.boundingBox()
  const touch=(type,dx,dy=100)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:
    dx==null?[]:[{id:1,x:Math.round(rect.x+dx),y:Math.round(rect.y+dy)}]})
  try{
    await touch('touchStart',40)
    await touch('touchMove',rect.width-6)
    await tip('S107')
    await touch('touchEnd')
    await pin('S107')
    const strip=await by('.chart-tip.fixed').boundingBox()
    assert(strip.y+strip.height<=rect.y)
    assert.equal((await chart.boundingBox()).y,rect.y)
    await touch('touchStart',rect.width-12)
    await touch('touchMove',12)
    await tip('S001')
    await touch('touchCancel')
    await tip('S107')
    await pin('S107')
    const before=await page.evaluate(()=>scrollY)
    await touch('touchStart',140,140)
    await touch('touchMove',142,50)
    await touch('touchEnd')
    await pin('S107')
    await page.waitForFunction(y=>scrollY>y,before)
  }finally{
    await css.evaluate(el=>el.remove())
    await cdp.detach()
  }
}
