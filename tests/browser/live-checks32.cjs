const assert=require('node:assert/strict')

exports.source=`@js
const [on,setOn]=useState(false)
const [done,setDone]=useState(true)
const [print,setPrint]=useState(false)
const [files,setFiles]=useState(["pdf"])
@end

<Stack gap={0}>
  <Switch label="同步进度" value={on} onChange={setOn}/>
  <Switch label="保留上次的排序" value={done} onChange={setDone}/>
  <Switch label="下次进入时直接打开上一次退出前正在阅读的章节" value={on} onChange={setOn}/>
  <Switch label="通知其他人" disabled value={on} onChange={setOn}/>
</Stack>

<Surface gap={0}>
  <Row justify="between"><Text weight="bold">今日阅读</Text><Text size="caption">{(Number(done)+Number(print))+"/2"}</Text></Row>
  <Checkbox presentation="task" label="读完第一章" value={done} onChange={setDone}/>
  <Checkbox presentation="task" label="记录本周阅读时看到的两段引文，并整理归还日期" value={print} onChange={setPrint}/>
</Surface>

<Theme accent="teal">
  <Grid columns={2} min={120}>
    <Checkbox label="导出书签" value={on} onChange={setOn}/>
    <Checkbox label="合并批注" value={done} onChange={setDone}/>
  </Grid>
  <Checkbox label="打印目录" disabled value={print} onChange={setPrint}/>
</Theme>

<Select multiple label="导出格式" value={files} onChange={setFiles}
  options={[{label:"PDF",value:"pdf"},{label:"EPUB",value:"epub"}]}/>`

exports.exercise=async(page,f)=>{
  const control=f.getByRole('switch',{name:'同步进度'})
  const bookmark=f.getByRole('checkbox',{name:'导出书签'})
  const task=f.getByRole('checkbox',{name:'读完第一章'})
  const track=control.locator('i')
  const state=()=>control.getAttribute('aria-checked')
  const count=async n=>{
    await page.waitForFunction(n=>statusLog.events.length>=n,n)
    assert.equal(await page.evaluate(()=>statusLog.events.length),n)
  }
  await page.setViewportSize({width:320,height:850})
  const rows=await f.locator('.switch,.check').evaluateAll(nodes=>nodes.map(n=>{
    const label=n.querySelector('span'),mark=n.querySelector('input,i')
    const bounds=n.getBoundingClientRect(),m=mark.getBoundingClientRect()
    return {height:bounds.height,width:m.width,firstLine:m.top+m.height/2-label.getBoundingClientRect().top-
      parseFloat(getComputedStyle(label).lineHeight)/2}
  }))
  assert(rows.every(r=>r.height>=36&&Math.abs(r.firstLine)<1))
  assert(rows[2].height>=rows[0].height+20)
  assert.equal(rows[0].width,36)
  assert.equal(rows[4].width,20)
  assert.equal(rows[6].width,16)
  assert(await f.getByRole('switch',{name:'通知其他人'}).isDisabled())
  assert(await f.getByRole('checkbox',{name:'打印目录'}).isDisabled())

  // The row's whitespace, track and keyboard all reach the same control.
  await control.click({position:{x:132,y:12}})
  assert.equal(await state(),'true')
  // The edited control updates optimistically. Its peers reflect the next
  // worker frame, which can arrive after the native input event.
  await f.getByRole('checkbox',{name:'导出书签',checked:true}).waitFor()
  assert(await bookmark.isChecked())
  await track.click()
  assert.equal(await state(),'false')
  await control.press('Space')
  assert.equal(await state(),'true')
  assert.equal(await track.evaluate(el=>getComputedStyle(el).outlineStyle),'solid')
  await control.press('Enter')
  assert.equal(await state(),'false')
  await count(4)

  await task.press('Space')
  assert(!await task.isChecked())
  await f.getByRole('switch',{name:'保留上次的排序',checked:false}).waitFor()
  await f.locator('.task').first().click({position:{x:218,y:12}})
  assert(await task.isChecked())
  const pdf=f.getByRole('checkbox',{name:'PDF'})
  await pdf.press('Space')
  assert(!await pdf.isChecked())
  await pdf.press('Space')
  assert(await pdf.isChecked())
  await count(8)
  try{
    await page.emulateMedia({reducedMotion:'reduce'})
    await bookmark.press('Space')
    await f.getByRole('switch',{name:'同步进度',checked:true}).waitFor()
    assert.equal(await state(),'true')
    assert.equal(await track.evaluate(el=>getComputedStyle(el,'::after').transitionDuration),'0s')
    assert.equal(await bookmark.evaluate(el=>getComputedStyle(el).appearance),'auto')
    assert.equal(await bookmark.evaluate(el=>getComputedStyle(el).accentColor),'rgb(8, 112, 99)')
    const check=f.locator('.task input:checked+svg').first()
    assert.equal(await check.evaluate(el=>getComputedStyle(el).strokeDashoffset),'0px')
    await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'})
    assert.equal(await f.locator('.task svg').first().isVisible(),false)
    assert.notEqual(await task.evaluate(el=>getComputedStyle(el).appearance),'none')
    assert(await track.evaluate(el=>getComputedStyle(el).backgroundColor!==getComputedStyle(el,'::after').backgroundColor))
  }finally{
    await page.emulateMedia({forcedColors:null,reducedMotion:null})
  }
}
