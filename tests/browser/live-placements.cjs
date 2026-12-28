const {join}=require('node:path')
const assert=require('node:assert/strict')
const fence=body=>'```dsh-live v1\n'+body+'\n```'

const plans=fence(`<Grid columns={2} min={100}>
  <Box drag="测温" dropGroup="观测" label="测温" fill="surface" pad="sm"><Text>测温</Text></Box>
  <Box drag="记录" dropGroup="观测" label="记录" fill="surface" pad="sm"><Text>记录</Text></Box>
</Grid>`)
const sites=fence(`@js
const [tasks,assign]=useState({})
function Station({name,x}) {
  return <g label={name} dropGroup="观测" onDrop={job=>assign({...tasks,[name]:job})}>
    <rect x={x} width={145} height={58} fill="accent" opacity={.12} rx={8}/>
    <text x={x+72} y={34} fontSize={15} textAnchor="middle">{name+" · "+(tasks[name]||"待安排")}</text>
  </g>
}
@end

<Scene viewBox="0 0 300 58" alt="两个观测站">
  <Station x={0} name="东岸"/>
  <Station x={155} name="西岸"/>
</Scene>`)
const note=fence(`@js
const [memo,edit]=useState("")
const [title,set]=useState("个人笔记")
@end

<Surface dropGroup="观测" label="笔记" onDrop={set} pad="sm"><Text>{title}</Text></Surface>

<Field label="备注" value={memo} onChange={edit}/>`)

exports.verify=async({page,live,replies,send,center,output})=>{
  const prior='上次观测的安排。', question='这次给两个观测站分配任务。'
  replies[prior]=sites
  replies[question]=['点一项任务，再点一个观测站。',plans,'东岸靠近林地，西岸面向开阔水面。',sites,
    '个人笔记单独保留。',note].join('\n\n')
  await page.setViewportSize({width:1200,height:1500})
  const frame=i=>live.nth(i).frameLocator('iframe')
  const button=(i,name)=>frame(i).getByRole('button',{name,exact:true})
  await send(prior)
  await button(0,'东岸').waitFor()
  await send(question)
  await frame(3).getByRole('textbox').waitFor({timeout:14000})
  const temp=button(1,'测温'),record=button(1,'记录'),east=button(2,'东岸'),west=button(2,'西岸')
  const armed=frame(2).locator('[data-can-drop]').first()
  const clear=()=>armed.waitFor({state:'detached'})
  const expectSite=text=>frame(2).getByText(text,{exact:true}).waitFor()
  await expectSite('东岸 · 待安排')
  await center(live.nth(2))
  await temp.press('Enter')
  await armed.waitFor()
  assert.equal(await frame(0).locator('[data-can-drop]').count(),0)
  assert.equal(await frame(3).locator('[data-can-drop]').count(),0)
  await east.press('Escape')
  await clear()
  await frame(1).locator('[aria-pressed=true]').waitFor({state:'detached'})
  await east.click()
  await expectSite('东岸 · 待安排')

  // A physical drag out of its isolated view must not deliver or swallow
  // the next click, even when the source frame never receives pointerup.
  await temp.dragTo(west)
  await temp.click()
  await armed.waitFor()
  await expectSite('西岸 · 待安排')
  await east.click()
  await expectSite('东岸 · 测温')
  await clear()
  await record.press('Space')
  await armed.waitFor()
  await west.press('Enter')
  await expectSite('西岸 · 记录')
  await clear()
  await frame(3).getByText('个人笔记',{exact:true}).waitFor()
  await frame(0).getByText('东岸 · 待安排',{exact:true}).waitFor()
  await page.mouse.move(0,0)
  await live.nth(1).locator('xpath=ancestor::*[@data-chat-flow-kind="assistant-step"][1]')
    .screenshot({path:join(output,'placements.png')})

  // Operate the host reset with the keyboard, so a pointerdown in the
  // outer document cannot itself cancel the pending selection.
  await record.click()
  await armed.waitFor()
  await live.nth(1).locator('summary[aria-label="视图选项"]').press('Enter')
  await live.nth(1).getByRole('button',{name:'重置',exact:true}).press('Enter')
  await clear()
  await east.click()
  await expectSite('东岸 · 测温')
  assert.equal(await live.locator('iframe[inert]').count(),0)
}
