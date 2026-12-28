const assert=require('node:assert/strict')

exports.source=`@js
const [n,set]=useState(0)
const [liked,like]=useState(false)
@end

<Row gap="sm">
  <Press variant="primary" onPress={()=>set(n+1)}><Icon name="plus"/>添加</Press>
  <Press onPress={()=>set(n-1)} disabled={n===0}>撤销</Press>
  <Press label="重置" variant="plain" onPress={()=>set(0)}><Icon name="reset"/></Press>
</Row>

<Text>{"数量 "+n}</Text>

<Grid columns={2} min={108}>
  <Press variant="option" selected={liked} onPress={()=>like(!liked)}>伴奏</Press>
  <Press variant="option" selected={!liked} onPress={()=>like(false)}>原声</Press>
</Grid>

<Row><Press variant="tile" onPress={()=>set(12)}>节选片段</Press><Press>稍后可用</Press></Row>

<Surface tone="inverse"><Theme accent="teal"><Press variant="primary" onPress={()=>set(5)}>使用五条示例</Press></Theme></Surface>

<Press label="加一份" onPress={()=>set(n+1)}>
  <Stack gap="xs">
    <Text>当前数量</Text>
    <Theme><Row><Value layout={{grow:1}} value={n}/><Icon name="plus"/></Row></Theme>
  </Stack>
</Press>

<Press label="恢复初值" onPress={()=>set(0)} />`

exports.exercise=async(page,f)=>{
  const get=name=>f.getByRole('button',{name})
  const add=get('添加'),reset=get('重置'),undo=get('撤销'),option=get('伴奏')
  const box=locator=>locator.evaluate(el=>[el.offsetWidth,el.offsetHeight,el.offsetLeft])
  const expect=n=>f.getByText('数量 '+n,{exact:true}).waitFor()
  assert(await undo.isDisabled())
  assert(await get('稍后可用').isDisabled())
  assert.deepEqual((await box(reset)).slice(0,2),[36,36])
  assert((await box(add))[0]>36)
  await add.press('Space')
  await expect(1)
  await add.press('Enter')
  await expect(2)
  assert(await undo.isEnabled())
  await undo.click()
  await expect(1)
  await reset.click()
  await expect(0)
  const before=await box(option)
  await option.press('Space')
  await f.getByRole('button',{name:'伴奏',pressed:true}).waitFor()
  assert.deepEqual(await box(option),before)
  await option.locator('.press-mark').evaluate(async el=>{
    getComputedStyle(el).opacity
    await Promise.all(el.getAnimations().map(a=>a.finished))
  })
  assert.equal(await option.locator('.press-mark').evaluate(el=>getComputedStyle(el).opacity),'1')
  await page.emulateMedia({reducedMotion:'reduce'})
  try{
    await add.hover()
    await page.mouse.down()
    assert.equal(await add.evaluate(el=>getComputedStyle(el).scale),'none')
    await page.mouse.up()
    await expect(1)
  }finally{
    await page.emulateMedia({reducedMotion:'no-preference'})
  }
  await get('使用五条示例').click()
  await expect(5)
  const composed=get('加一份')
  assert.equal(await composed.locator('button,div,input,select,[tabindex]').count(),0)
  await composed.locator('.value').click()
  await expect(6)
  await composed.press('Space')
  await expect(7)
  assert.equal(await composed.locator('.value b').innerText(),'7')
  assert.equal(await get('恢复初值').innerText(),'恢复初值')
  assert.equal(await reset.innerText(),'')
  await get('恢复初值').click()
  await expect(0)
}
