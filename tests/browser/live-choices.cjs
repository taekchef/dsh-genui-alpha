const assert=require('node:assert/strict')

exports.source=`@js
const [rate,pick]=useState(1)
const [view,choose]=useState(null)
const [seat,book]=useState("")
const [days,schedule]=useState([1,3])
const [stop,ride]=useState(null)
const routes=[
  {label:"环湖东线",value:1,detail:"东站出发"},
  {label:"环湖西线",value:2,detail:"停运",disabled:true},
  {label:"滨江支线",value:3,detail:"西站出发"}
]
@end

<Select label="播放倍速" options={[0.75,1,1.25,1.5]} value={rate} onChange={pick}/>

<Text>剩余 {60/rate} 分钟</Text>

<Select label="版式" options={["只看正文与插图","展开关键步骤和细节","对照原稿与修订稿"]} value={view} onChange={choose}/>

<Select label="分组" presentation="menu" options={["甲","乙"]} value={seat||null} onChange={book}/>

<Select label="座位" options={[{label:"请选择…",value:""},{label:"前排",value:"甲"},{label:"后排",value:"乙"}]} value={seat} onChange={book}/>

<Select label="出发日期" presentation="segments" multiple value={days} onChange={schedule} options={[
  {label:"周一上午出发",value:1},{label:"周二下午出发",value:2},{label:"周三上午出发",value:3}
]}/>

<Select label="可选日期" presentation="segments" multiple searchable options={[1,2,3]} value={days} onChange={schedule}/>

<Text>{"日期 "+days.join(",")}</Text>

<Select label="路线" presentation="list" searchable options={routes} value={stop} onChange={ride}/>

<Text>{stop===null?"未选路线":"路线 "+stop}</Text>`

exports.exercise=async(page,f)=>{
  const radio=(group,name)=>f.getByRole('group',{name:group}).getByRole('radio',{name,exact:true})
  await radio('播放倍速','1').press('ArrowRight')
  await f.getByText('剩余 48 分钟').waitFor()
  assert(await radio('播放倍速','1.25').isChecked())
  const target=radio('版式','展开关键步骤和细节')
  await target.click()
  await f.locator('.radios.segments').filter({hasText:'版式'}).locator('.segment-chip').waitFor()
  await page.setViewportSize({width:320,height:850})
  await f.locator('.radios.list').filter({hasText:'版式'}).waitFor()
  assert(await target.evaluate(el=>el.checked&&el===document.activeElement))
  const seat=f.getByRole('combobox',{name:'座位'})
  const group=f.getByRole('combobox',{name:'分组'})
  assert.equal(await seat.innerText(),'请选择')
  await seat.click()
  assert.equal(await f.getByRole('option').count(),2)
  await f.getByRole('option',{name:'后排'}).click()
  await group.getByText('乙').waitFor()
  await group.click()
  await f.getByRole('option',{name:'甲'}).click()
  await seat.getByText('前排').waitFor()
  assert.deepEqual(await page.evaluate(()=>statusLog.events.map(e=>e.value)),[1.25,'展开关键步骤和细节','乙','甲'])
  await page.setViewportSize({width:664,height:850})

  const days=f.getByRole('group',{name:'出发日期'})
  await days.locator('.radio-line input[type=checkbox]:checked+span svg').first().waitFor()
  assert.equal(await days.locator('.radio-line span svg').count(),2)
  assert.equal(await days.locator('.segment-chip').count(),0)
  const labels=days.locator('.radio-line span')
  const metrics=()=>labels.evaluateAll(els=>els.map(el=>[el.offsetWidth,getComputedStyle(el).fontWeight]))
  const before=await metrics()
  const middle=days.getByRole('checkbox',{name:'周二下午出发'})
  await middle.press('Space')
  await f.getByText('日期 1,3,2').waitFor()
  assert.deepEqual(await metrics(),before)
  await page.setViewportSize({width:250,height:850})
  await days.locator('.radio-line .check').first().waitFor()
  assert(await middle.evaluate(el=>el.checked&&el===document.activeElement))
  await middle.click()
  await f.getByText('日期 1,3',{exact:true}).waitFor()

  const filter=f.getByRole('searchbox',{name:'搜索可选日期'})
  const filtered=f.getByRole('group',{name:'可选日期'})
  await filter.fill('２')
  assert.equal(await filtered.getByRole('checkbox').count(),1)
  await filter.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  assert.equal(await filtered.getByRole('checkbox',{checked:true}).count(),0)
  await filter.press('Enter')
  await f.getByText('日期 1,3,2').waitFor()
  assert.equal(await filter.inputValue(),'２')
  await filter.press('Escape')
  assert.equal(await filtered.getByRole('checkbox',{checked:true}).count(),3)
  const search=f.getByRole('searchbox',{name:'搜索路线'})
  await search.fill('西站')
  assert.equal(await f.getByRole('group',{name:'路线'}).getByRole('radio').count(),1)
  await search.press('ArrowDown')
  const selected=radio('路线','滨江支线')
  assert(await selected.evaluate(el=>el===document.activeElement))
  await selected.press('Space')
  await f.getByText('路线 3',{exact:true}).waitFor()
  await selected.press('Escape')
  assert(await search.evaluate(el=>el===document.activeElement&&el.value===''))
  await search.fill('停运')
  await search.press('Enter')
  assert(await radio('路线','环湖西线').isDisabled())
  await search.fill('不存在')
  await f.getByText('没有匹配项').waitFor()
  await search.press('Escape')
  assert(await selected.isChecked())
  assert.deepEqual(await page.evaluate(()=>statusLog.events.slice(4).map(e=>e.value)),[[1,3,2],[1,3],[1,3,2],3])
  await page.setViewportSize({width:664,height:850})
}
