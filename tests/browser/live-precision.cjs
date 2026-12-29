const assert=require('node:assert/strict')

exports.source=`@js
const [v,set]=useState(20)
const [last,save]=useState(20)
const [p,move]=useState([2,3])
@end
<Slider label="重量" value={v} onChange={set} min={0} max={100} step={0.5} unit="克" onCommit={save}/>

<Slider label="上限" value={90} onChange={set} min={0} max={100} disabled/>

<Scene viewBox="0 0 300 100" alt="位置和配重">
  <Handle label="位置" value={p} onChange={move} min={[0,0]} max={[10,10]} from={[20,80]} to={[120,20]} step={0.5}/>
  <Handle label="配重" value={v} onChange={set} min={0} max={100} step={0.5} from={[165,60]} to={[285,60]}/>
</Scene>

<Text>位置 {p[0]} 和 {p[1]}，重量 {v}，上次确认 {last}</Text>

<NumberField label="坐标" value={1/3} onChange={set} step={0.1}/>`

exports.exercise=async(page,f)=>{
  const reading=f.locator('.reading')
  const exact=f.locator('.slider .exact input')
  const events=()=>page.evaluate(()=>statusLog.events.map(e=>e.value))
  const commits=()=>page.evaluate(()=>statusLog.commits.map(e=>e.value))
  assert.equal(await reading.count(),1)
  assert.equal(await f.locator('.exact').count(),0)
  await reading.click()
  assert.equal(await exact.inputValue(),'20')
  await exact.fill('28.2')
  await exact.press('Enter')
  assert(await exact.evaluate(el=>el.validity.stepMismatch))
  await exact.fill('12')
  await exact.press('Escape')
  await reading.waitFor()
  assert(await reading.evaluate(el=>el===document.activeElement))
  assert.deepEqual(await events(),[])
  assert.deepEqual(await commits(),[])
  await reading.press('Enter')
  await exact.fill('35.5')
  await exact.press('Enter')
  await f.getByText('位置 2 和 3，重量 35.5，上次确认 35.5').waitFor()
  assert.deepEqual(await events(),[35.5,35.5])
  assert.deepEqual(await commits(),[35.5])
  const position=f.locator('.position input')
  const point=f.locator('[data-drag]').first()
  await point.click()
  assert.equal(await position.count(),2)
  await position.first().fill('5.5')
  await position.last().fill('11')
  await f.getByRole('button',{name:'确定'}).click()
  assert(await position.last().evaluate(el=>el.validity.rangeOverflow))
  assert.equal((await events()).length,2)
  await position.last().fill('4')
  await position.last().press('Enter')
  await f.getByText('位置 5.5 和 4，重量 35.5，上次确认 35.5').waitFor()
  assert.deepEqual((await events()).at(-1),[5.5,4])
  assert(await point.evaluate(el=>el===document.activeElement))
  const weight=f.locator('[data-drag]').last()
  await weight.press('Enter')
  await weight.press('Tab')
  assert(await position.evaluate(el=>el===document.activeElement))
  await position.fill('85')
  await position.press('Escape')
  await position.waitFor({state:'hidden'})
  assert(await weight.evaluate(el=>el===document.activeElement))
  await weight.click()
  await position.fill('62')
  await f.getByRole('button',{name:'确定'}).click()
  await f.getByText('位置 5.5 和 4，重量 62，上次确认 35.5').waitFor()
  assert.deepEqual(await events(),[35.5,35.5,[5.5,4],62])
  assert.deepEqual(await commits(),[35.5])
  await page.setViewportSize({width:320,height:760})
  await point.click()
  await position.first().waitFor()
  assert(await position.first().evaluate(el=>el.ownerDocument.documentElement.scrollWidth<=innerWidth))
  await reading.click()
  await position.first().waitFor({state:'hidden'})
  await exact.press('Escape')
  const spin=f.getByRole('spinbutton',{name:'坐标'})
  assert.equal(await spin.inputValue(),'≈0.33333')
  await spin.focus()
  assert.equal(await spin.inputValue(),String(1/3))
  await spin.blur()
  assert.equal(await spin.inputValue(),'≈0.33333')
  assert.deepEqual(await events(),[35.5,35.5,[5.5,4],62])
}
