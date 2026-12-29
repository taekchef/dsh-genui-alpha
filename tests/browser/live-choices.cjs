const assert=require('node:assert/strict')

exports.source=`@js
const [rate,pick]=useState(1)
const [view,choose]=useState(null)
const [seat,book]=useState("")
@end

<Select label="播放倍速" options={[0.75,1,1.25,1.5]} value={rate} onChange={pick}/>

<Text>剩余 {60/rate} 分钟</Text>

<Select label="版式" options={["只看正文与插图","展开关键步骤和细节","对照原稿与修订稿"]} value={view} onChange={choose}/>

<Select label="分组" presentation="menu" options={["甲","乙"]} value={seat||null} onChange={book}/>

<Select label="座位" options={[{label:"请选择…",value:""},{label:"前排",value:"甲"},{label:"后排",value:"乙"}]} value={seat} onChange={book}/>`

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
}
