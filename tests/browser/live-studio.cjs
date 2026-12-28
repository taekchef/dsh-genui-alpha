const assert=require('node:assert/strict')

// Use the same complete answer with the standalone renderer and installed DSH plugin.
exports.exercise=async (page,f,{isolated=false}={})=>{
  const source=f.getByRole('button',{name:'薄荷色片'})
  const lamp=f.getByRole('button',{name:'左灯',exact:true})
  const person=f.getByRole('button',{name:/^人物\s/})
  const wire=f.locator('line[data-direct]').first()
  const value=()=>wire.evaluate(el=>Number(el.getAttribute('x2')))
  const count=()=>page.evaluate(()=>statusLog.events.filter(e=>e.kind==='onCommit').length)
  const center=async el=>{
    const {x,y,width,height}=await el.boundingBox()
    return [x+width/2,y+height/2]
  }
  const mouse=page.mouse
  const [x,y]=await center(person)
  const step=(await f.locator('.scene svg').boundingBox()).width/400
  assert.equal(await value(),200)
  await mouse.move(x,y)
  await mouse.down()
  await mouse.move(x-step*60,y+step*24,{steps:7})
  assert(Math.abs(await value()-140)<1)
  await f.getByText(/左灯约强/).waitFor()
  if(isolated)assert.equal(await count(),0)
  await page.keyboard.press('Escape')
  await mouse.up()
  await f.getByText(/两侧受光基本相等/).waitFor()
  assert.equal(await value(),200)
  await mouse.move(x,y)
  await mouse.down()
  await mouse.move(x-step*60,y+step*24,{steps:6})
  await mouse.up()
  await f.getByText(/左灯约强/).waitFor()
  if(isolated)assert.equal(await count(),1)
  const before=await value()
  await person.press('ArrowRight')
  await page.waitForTimeout(100)
  assert(Math.abs(await value()-before-1)<.01)
  await mouse.move(...await center(source))
  await mouse.down()
  await mouse.move(...await center(lamp),{steps:10})
  await f.locator('[data-drop-target]').waitFor()
  await mouse.up()
  await f.getByText('左灯 · 薄荷').waitFor()
  await f.getByRole('button',{name:'人物归位'}).click()
  await f.getByText(/两侧受光基本相等/).waitFor()
  if(!isolated)return
  await person.click()
  await f.locator('g[data-drag][aria-pressed=true]').waitFor()
  await mouse.click(x+step*65,y+16)
  await f.getByText(/右灯约强/).waitFor()
  assert.equal(await count(),3)
  const cdp=await page.context().newCDPSession(page)
  try{
    const [a,b]=await center(person.locator('text'))
    const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:dx===undefined?[]:[{x:a+dx,y:b}]})
    await touch('touchStart',0)
    await touch('touchMove',-135*step)
    await touch('touchEnd')
    await f.getByText(/左灯约强/).waitFor()
    assert.equal(await count(),4)
  } finally {await cdp.detach()}
}
