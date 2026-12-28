const assert=require('node:assert/strict')

exports.source=`@js
const [d,date]=useState('2028-01-31')
const [t,time]=useState('09:30')
const [confirmed,commit]=useState('')
@end

<Grid columns={2} min={210}>
  <Field label="日期" type="date" value={d} onChange={date}/>
  <Field label="时间" type="time" value={t} onChange={time} onCommit={commit}/>
</Grid>
<Text>{d+' / '+t+' / '+(confirmed||'未确认')}</Text>
<Field label="只读" type="date" value={d} readOnly onChange={date}/>
<Field label="锁定" type="time" value={t} disabled onChange={time}/>`

exports.exercise=async(page,f)=>{
  const text=name=>f.getByRole('textbox',{name,exact:true})
  const button=name=>f.getByRole('button',{name,exact:true})
  const panel=f.getByRole('dialog')
  const events=()=>page.evaluate(()=>statusLog.events.map(e=>e.value))
  const date=text('日期'),time=text('时间')
  await page.setViewportSize({width:690,height:850})
  const y=el=>el.evaluate(node=>node.getBoundingClientRect().top)
  const aligned=await y(date)
  assert.equal(await y(time),aligned)
  await button('选择日期').click()
  await panel.waitFor()
  assert.equal(await y(time),aligned)
  assert(await panel.evaluate(el=>el.getBoundingClientRect().right<=innerWidth))
  await button('下一个月').click()
  await button('2028-02-29').click()
  await panel.waitFor({state:'hidden'})
  assert.equal(await date.inputValue(),'2028-02-29')
  await date.press('ArrowDown')
  await button('2028-02-29').press('ArrowRight')
  assert(await button('2028-03-01').evaluate(el=>el===document.activeElement))
  await button('2028-03-01').press('Escape')
  await panel.waitFor({state:'hidden'})
  await date.fill('2027-02-29')
  await date.press('Enter')
  assert.equal(await date.getAttribute('aria-invalid'),'true')
  await date.press('Escape')
  assert.equal(await date.inputValue(),'2028-02-29')
  await date.fill('20290228')
  await f.getByText('2029-02-28 / 09:30 / 未确认').waitFor()
  await time.click()
  await panel.waitFor()
  assert.equal(await y(date),aligned)
  const hour=f.getByRole('spinbutton',{name:'小时'})
  const minute=f.getByRole('spinbutton',{name:'分钟'})
  await hour.locator('[data-value="10"]').click()
  await minute.press('ArrowUp')
  await f.getByText('2029-02-28 / 10:29 / 未确认').waitFor()
  await button('完成').click()
  await panel.waitFor({state:'hidden'})
  await time.fill('2359')
  await time.press('Enter')
  await f.getByText('2029-02-28 / 23:59 / 23:59').waitFor()
  await time.press('ArrowDown')
  await hour.press('Home')
  await minute.press('Home')
  await f.getByText('2029-02-28 / 00:00 / 23:59').waitFor()
  await text('只读').click()
  await panel.waitFor({state:'hidden'})
  await button('选择时间').click()
  await minute.evaluate(el=>{
    el.scrollTop=el.firstElementChild.offsetHeight*42
    el.closest('[role=dialog]').querySelector('.picker-foot button:last-child').click()
  })
  await f.getByText('2029-02-28 / 00:42 / 23:59').waitFor()
  assert(await button('选择只读').isDisabled())
  assert(await button('选择锁定').isDisabled())
  assert.deepEqual(await events(),['2028-02-29','2029-02-28','10:30','10:29','23:59','23:59','00:59','00:00','00:42'])
}
