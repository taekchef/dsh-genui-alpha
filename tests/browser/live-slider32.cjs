const assert=require('node:assert/strict')

exports.source=`@js
const [x,set]=useState(25)
const [pair,both]=useState([20,80])
const [cost,price]=useState(15)
const [final,save]=useState(25)
@end

<Slider label="阅读进度" unit="%" min={0} max={100} value={x} onChange={set} onCommit={save}/>

<RangeSlider label="阅读范围" min={0} max={100} value={pair} unit="%" onChange={both}/>

<Surface><Theme accent="teal">
  <Slider label="第二批购入单价" unit="元" step={0.5} min={5} max={25} value={cost} onChange={price}/>
  <Slider label="锁定" value={x} onChange={set} disabled/>
</Theme></Surface>

<Text>上次确认 {final}</Text>`

exports.exercise=async(page,f)=>{
  const input=f.getByRole('slider',{name:'阅读进度'})
  const dual=f.locator('.duo-thumb')
  const local=f.getByRole('slider',{name:'第二批购入单价'})
  const commits=()=>page.evaluate(()=>statusLog.events.filter(e=>e.kind==='onCommit').map(e=>e.value))
  const read=value=>f.locator('.slider input[aria-valuetext="'+value+' %"]').waitFor()
  const pair=value=>f.locator('.duo-thumb:first-child[aria-valuenow="'+value+'"]').waitFor()
  const mouse=page.mouse
  const box=await input.boundingBox()
  const knob=await input.evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--knob')))
  const x=box.x+knob/2+(box.width-knob)*.25,y=box.y+box.height/2
  const track=await f.locator('.duo-track').boundingBox()
  assert(Math.abs(track.x-knob/2-box.x)<1)
  assert(Math.abs(track.width+knob-box.width)<1)
  assert(await f.getByRole('slider',{name:'锁定'}).isDisabled())

  // Escape must discard the rest of the same native drag, including release.
  await mouse.move(x,y)
  await mouse.down()
  await mouse.move(x+80,y)
  await f.locator('.slider input[aria-label="阅读进度"]:not([aria-valuetext="25 %"])').waitFor()
  await page.keyboard.press('Escape')
  await read(25)
  await mouse.move(x+120,y)
  await mouse.up()
  assert.equal(await input.inputValue(),'25')

  await input.press('End')
  await read(100)
  await f.getByText('上次确认 100').waitFor()
  assert.deepEqual(await commits(),[100])
  await input.press('Home')
  await read(0)
  await page.keyboard.down('ArrowRight')
  await read(1)
  await page.keyboard.press('Escape')
  await read(0)
  await page.keyboard.down('ArrowRight')
  await page.keyboard.up('ArrowRight')
  assert.equal(await input.inputValue(),'0')
  await input.press('ArrowRight')
  await read(1)
  await f.getByText('上次确认 1',{exact:true}).waitFor()
  assert.deepEqual(await commits(),[100,0,1])

  // A bare-track mouse press previews immediately. Cancel, then commit normally.
  const jumpX=track.x+track.width*.4,mid=track.y+track.height/2
  await mouse.move(jumpX,mid)
  await mouse.down()
  await pair(40)
  await page.keyboard.press('Escape')
  await mouse.up()
  await pair(20)
  await mouse.click(jumpX,mid)
  await pair(40)
  await dual.first().press('End')
  await pair(80)
  assert.equal(await dual.last().getAttribute('aria-valuemin'),'80')
  await dual.first().press('PageDown')
  await pair(70)
  await local.press('ArrowLeft')
  await f.locator('.slider input[aria-valuetext="14.5 元"]').waitFor()
}
