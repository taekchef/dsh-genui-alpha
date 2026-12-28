const assert=require('node:assert/strict')

exports.source=`@js
const [done,setDone]=useState(false)
const [part,setPart]=useState(null)
const [time,setTime]=useState(15)
const [target,setTarget]=useState(6)
const [selected,setSelected]=useState([])
const topics=[
  {label:"会计基础",value:1,detail:"概念与分录"},
  {label:"报表",value:2,disabled:true},
  {label:"存货",value:"1",detail:"期末计价"}
]
function Stat({name,n}) {
  return <Stack gap={0}><Text>{name}</Text><Value tone="accent">{n}</Value></Stack>
}
@end

<Stack gap={0}>
  <Meter label="复习进度" value={done?1:0} max={2}/>
  <Theme accent="teal">
    <Checkbox presentation="task" label="整理错题，写下每道题的错误原因并对照课本核对" value={done} onChange={setDone}/>
    <Checkbox presentation="task" label="参加模拟考" disabled value={false} onChange={setDone}/>
  </Theme>
</Stack>

<Select presentation="list" label="复习科目" value={part} onChange={setPart} options={topics}/>

{part===1?"复习基础":part==="1"?"复习存货":"尚未选科目"}

<Select label="跳到科目" value={part} onChange={setPart} options={topics}/>

<Select presentation="segments" label="复习安排" value={time} onChange={setTime} options={[
  {label:"15 分钟热身准备",value:15},
  {label:"30 分钟概念复习",value:30},
  {label:"45 分钟独立练习",value:45},
  {label:"60 分钟模拟测验",value:60}
]}/>

<Grid columns={2} min={160} gap={12}>
  <Stat name="计划时长" n={time}/>
  <Theme accent="teal"><Theme accent="rose">
    <Stat name="目标题数" n={target}/>
    <Stat name="已做题数" n={done?1:0}/>
  </Theme></Theme>
  <Stat name="剩余题数" n={target-(done?1:0)}/>
</Grid>

<Row>
  <Slider label="练习" min={1} max={12} value={target} onChange={setTarget}/>
  <Theme accent="teal"><Theme accent="rose">
    <Slider label="订正" min={1} max={12} value={target} onChange={setTarget}/>
  </Theme></Theme>
</Row>

<Row distribute="equal" gap={0}>
  <Text>计划</Text>
  <Theme accent="rose"><Theme accent="teal"><Text>复习和订正</Text></Theme></Theme>
</Row>

<Row>
  <Text>备注</Text>
  <Theme accent="teal"><Text layout={{grow:1}}>优先核对错题</Text></Theme>
</Row>

<Box gap={0}>
  <Theme accent="rose">
    <Text>专注复习</Text>
    <Text>每轮后休息五分钟。</Text>
  </Theme>
</Box>

<Select multiple label="关注内容" options={topics} value={selected} onChange={setSelected}/>

<Text>{"选择 "+JSON.stringify(selected)}</Text>`

// The shared harness first renders at 320/375/664px in both color schemes.
exports.verifyControls=async ({page,mount:f})=>{
  const task=f.getByRole('checkbox',{name:/整理错题/})
  const meter=f.getByRole('meter',{name:'复习进度'})
  await f.locator('.task span').first().click()
  await f.locator('[role=meter][aria-valuenow="1"]').waitFor()
  assert(await task.isChecked())
  assert.equal(await f.locator('.task span').first().evaluate(el=>getComputedStyle(el).textDecorationLine),'line-through')
  assert(await f.getByRole('checkbox',{name:'参加模拟考'}).isDisabled())
  await task.press('Space')
  await f.locator('[role=meter][aria-valuenow="0"]').waitFor()
  assert.equal(await meter.getAttribute('aria-valuemax'),'2')

  const radio=name=>f.getByRole('radio',{name,exact:true})
  assert.equal(await f.locator('.radios.list :checked').count(),0)
  await f.getByRole('group',{name:'复习科目'}).getByText('概念与分录',{exact:true}).click()
  await f.getByText('复习基础',{exact:true}).waitFor()
  assert(await radio('报表').isDisabled())
  await radio('会计基础').press('ArrowDown')
  await f.getByText('复习存货',{exact:true}).waitFor()
  assert(await radio('存货').isChecked())
  const menu=f.getByRole('combobox',{name:'跳到科目'})
  await menu.click()
  const accounting=f.getByRole('option',{name:/会计基础/})
  assert.equal(await accounting.locator('small').textContent(),'概念与分录')
  await accounting.click()
  assert.equal(await menu.textContent(),'会计基础 · 概念与分录')
  await f.getByText('复习基础',{exact:true}).waitFor()
  const multi=f.getByRole('group',{name:'关注内容'})
  const background=async item=>{
    await item.hover()
    return item.evaluate(el=>getComputedStyle(el.parentElement).backgroundColor)
  }
  const hover=await background(radio('存货'))
  assert.notEqual(hover,'rgba(0, 0, 0, 0)')
  assert.equal(await background(multi.getByRole('checkbox',{name:'存货'})),hover)
  assert.notEqual(await background(radio('报表')),hover)
  await multi.getByRole('checkbox',{name:'存货'}).click()
  await multi.getByRole('checkbox',{name:'会计基础'}).press('Space')
  await f.getByText('选择 ["1",1]',{exact:true}).waitFor()
  assert(await multi.getByRole('checkbox',{name:'报表'}).isDisabled())

  const widths=locator=>locator.evaluateAll(els=>els.map(el=>el.getBoundingClientRect().width))
  for(const selector of ['.row .slider','.row.equal .txt']){
    const [first,second]=await widths(f.locator(selector))
    assert(first>250&&Math.abs(first-second)<1,selector+' lost sizing inside Theme')
  }
  assert.equal(await f.getByText('优先核对错题').evaluate(el=>getComputedStyle(el.parentElement).flexGrow),'1')
  const [top,bottom]=await f.locator('.stack > .theme > p').evaluateAll(els=>els.map(el=>el.getBoundingClientRect().toJSON()))
  assert.equal(bottom.top,top.bottom)
  const columns=()=>f.locator('.grid .stack').evaluateAll(els=>new Set(els.map(el=>el.getBoundingClientRect().left)).size)
  assert.equal(await columns(),2)
  const group=f.getByRole('group',{name:'复习安排'})
  await group.locator('.radio-line').waitFor()
  assert.match(await group.getAttribute('class'),/segments/)
  await radio('15 分钟热身准备').press('ArrowRight')
  await f.locator('.grid .value b').filter({hasText:'30'}).waitFor()
  const chosen=radio('30 分钟概念复习')
  for(const width of [320,664]){
    await page.setViewportSize({width,height:850})
    await f.locator('.radios.'+(width===320?'list':'segments')).filter({hasText:'复习安排'}).waitFor()
    assert(await chosen.evaluate(el=>el.checked&&el===document.activeElement))
    assert.equal(await columns(),width===320?1:2)
  }
}
