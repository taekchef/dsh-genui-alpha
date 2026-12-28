const assert=require('node:assert/strict')

exports.source=`@js
const [focus,change]=useState(0)
const [route,choose]=useState("all")
const [park,book]=useState(null)
const [gear,equip]=useState([])
const [stop,ride]=useState(3)
const [n,setN]=useState(5)
const presets=[{label:"四份",value:4},{label:"五份",value:5}]
const lines=[
  {label:"全天",value:"all"},
  {label:"仅上午出发",value:"am"},
  {label:"傍晚返程",value:"pm",disabled:true}
]
const parks=[
  {label:"城市步道",value:1,detail:"沿江 3 公里，步行约 40 分钟"},
  {label:"栈道",value:2,detail:"维护中",disabled:true},
  {label:"林间小路",value:3,detail:"有短坡，可在半程折返"}
]
const kits=[
  {value:"bag",label:"相机包",detail:"摄影"},
  {value:"cap",label:"防雨罩",detail:"摄影",disabled:true},
  {value:"card",label:"存储卡",detail:"摄影"},
  {value:"coat",label:"外套",detail:"夜间降温时穿着，选择有防风内衬的轻便款"}
]
@end

<Select label="看哪段" presentation="segments" value={focus} onChange={change} options={[
  {label:"去程",value:0},{label:"返程",value:1},{label:"往返",value:2}
]}/>

<Select label="筛选班次" presentation="segments" value={route} onChange={choose} options={lines}/>

<Select label="出发时段" value={route} onChange={choose} options={lines}/>

<Select label="步行路线" presentation="segments" value={park} onChange={book} options={parks}/>

<Select label="随身装备" value={gear} onChange={equip} options={kits} multiple searchable/>

<Select label="返程车站" value={stop} onChange={ride} searchable options={[
  {value:1,label:"湖滨",detail:"码头"},{value:2,label:"湖滨",detail:"南门"},{value:3,label:"南街"}
]}/>

<Text>{route+" · "+gear.join(",")+" · "+stop}</Text>

<Slider label="数量" value={n} min={2} max={8} onChange={setN}/>

<Select label="快捷" presentation="segments" value={n} onChange={setN} options={presets}/>

<Select label="份数" value={n} onChange={setN} options={presets}/>

<Text>合计 {n*2} 元</Text>`

exports.exercise=async(page,f)=>{
  const group=label=>f.getByRole('group',{name:label})
  const box=label=>f.getByRole('combobox',{name:label})
  const option=name=>f.getByRole('option',{name})
  const line=group('筛选班次')
  assert.equal(await group('步行路线').locator('.radio-line small').count(),3)
  const menu=box('出发时段')
  assert.equal(await menu.locator('svg').evaluate(el=>getComputedStyle(el).opacity),'1')
  const anchor=()=>group('步行路线').evaluate(el=>el.getBoundingClientRect().top)
  const top=await anchor()
  await menu.click()
  await f.locator('.ed-panel[data-side=below]').waitFor()
  assert.equal(await anchor(),top)
  assert.equal(await option('全天').getAttribute('aria-selected'),'true')
  await group('步行路线').locator('legend').click()
  await f.getByRole('listbox').waitFor({state:'hidden'})
  const chip=line.getByRole('radio',{name:'仅上午出发'})
  // The tray above the visible chip also belongs to the target.
  await chip.click({position:{x:9,y:1}})
  await f.getByText('am ·  · 3',{exact:true}).waitFor()
  assert(await chip.isChecked())
  await page.setViewportSize({width:206,height:850})
  await f.locator('.list').filter({hasText:'筛选班次'}).waitFor()
  assert(await chip.evaluate(el=>el===document.activeElement&&el.checked))
  await chip.press('ArrowDown')
  await f.getByText('all ·  · 3',{exact:true}).waitFor()
  await page.setViewportSize({width:320,height:850})
  await f.locator('.segments').filter({hasText:'筛选班次'}).waitFor()
  const input=box('随身装备'),bag=option(/相机包/),card=option(/存储卡/)
  await input.fill('摄影')
  await card.waitFor()
  const y=()=>card.evaluate(el=>el.getBoundingClientRect().top)
  const before=await y()
  await bag.click()
  await f.getByText('已选 1 项').waitFor()
  assert.equal(await y(),before)
  assert.equal(await input.inputValue(),'摄影')
  assert(await input.evaluate(el=>el===document.activeElement))
  await input.press('ArrowDown')
  await input.press('ArrowDown')
  assert.equal(await input.getAttribute('aria-activedescendant'),await card.getAttribute('id'))
  await input.press('Enter')
  await f.getByText('已选 2 项').waitFor()
  assert.equal(await card.getAttribute('aria-selected'),'true')
  await input.press('Escape')
  assert.equal(await input.inputValue(),'')
  assert.equal(await input.getAttribute('aria-expanded'),'false')
  await input.press('Backspace')
  const remove=f.getByRole('button',{name:/移除 存储卡/})
  assert(await remove.evaluate(el=>el===document.activeElement))
  await remove.press('Delete')
  await f.getByText('已选 1 项').waitFor()
  assert.equal(await input.getAttribute('aria-expanded'),'false')
  const station=box('返程车站')
  await station.fill('南门')
  await station.press('Enter')
  await f.getByText('all · bag · 2',{exact:true}).waitFor()
  assert.equal(await station.getAttribute('aria-expanded'),'false')
  const quantity=f.getByRole('slider',{name:'数量'})
  const shortcuts=group('快捷'),count=box('份数')
  await quantity.press('ArrowRight')
  await f.getByText('合计 12 元',{exact:true}).waitFor()
  assert.equal(await shortcuts.locator('input:checked,.segment-chip').count(),0)
  await group('快捷（当前 6）').waitFor()
  await box('份数（当前 6）').waitFor()
  assert.equal(await count.innerText(),'请选择')
  await count.press('ArrowDown')
  await option('四份').waitFor()
  assert.equal(await count.getAttribute('aria-activedescendant'),await option('四份').getAttribute('id'))
  assert.equal(await f.locator('[role=option][aria-selected=true]').count(),0)
  await count.press('Enter')
  await f.getByText('合计 8 元',{exact:true}).waitFor()
  assert(await shortcuts.getByRole('radio',{name:'四份'}).isChecked())
  await quantity.press('ArrowLeft')
  await group('快捷（当前 3）').waitFor()
  await shortcuts.getByRole('radio',{name:'五份'}).press('Space')
  await f.getByText('合计 10 元',{exact:true}).waitFor()
  assert.equal(await count.innerText(),'五份')
}
