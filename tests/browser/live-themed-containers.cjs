const assert=require('node:assert/strict')

const prefix=`@js
const [active,toggle]=useState(false)
function Scope({children}){return <Theme accent="teal">{children}</Theme>}
@end

<Split min={190} gap="sm">
  <Scope>
    <Theme>
      <Surface><Text tone="accent">三角形</Text></Surface>
    </Theme>
    <Theme accent="rose">
      <Surface><Text tone="accent">圆形</Text></Surface>
    </Theme>
  </Scope>
</Split>

<Viewport pan zoom>
  <Theme accent="rose">
    <>
      <Theme>
        <Scene viewBox="0 0 320 100" alt="图形">
          <Theme accent="teal">
            <g label="选择三角形" onPress={()=>toggle(!active)} selected={active}>
              <polygon points="80,16 116,80 44,80" fill="accent"/>
            </g>
          </Theme>
`
const tail=`          <circle cx="240" cy="50" r="32" fill="accent"/>
        </Scene>
      </Theme>
    </>
  </Theme>
</Viewport>

<Text>{active?"已选三角形":"未选择"}</Text>`

exports.source=prefix+tail
exports.exercise=async(page,f)=>{
  const view=page.frames()[1]
  const swatches=await f.locator('.split .txt').evaluateAll(ns=>ns.map(n=>getComputedStyle(n).color))
  assert.notEqual(swatches[0],swatches[1])
  const fills=await f.locator('.scene polygon,.scene circle').evaluateAll(ns=>ns.map(n=>getComputedStyle(n).fill))
  assert.deepEqual(fills,swatches)
  for(const width of [664,320]){
    await page.setViewportSize({width,height:850})
    await view.waitForFunction(wide=>{
      const [left,right]=Array.from(document.querySelectorAll('.split .surface'),el=>el.getBoundingClientRect())
      return wide ? left.top===right.top && left.right<right.left : left.bottom<right.top
    },width===664)
  }
  await page.evaluate(source=>setSource(source,'open'),prefix)
  const button=f.getByRole('button',{name:'选择三角形'})
  await button.click()
  await f.locator('.scene g[aria-pressed=true]').waitFor()
  const svg=await f.locator('.scene svg').elementHandle()
  await f.getByRole('button',{name:'放大',exact:true}).click()
  const zoom=f.locator('.vpTools .ed-vh')
  assert.equal(await zoom.textContent(),'200%')
  await page.evaluate(source=>appendSource(source,'closed'),tail)
  await f.getByText('已选三角形').waitFor()
  assert(await svg.evaluate(el=>el.isConnected))
  assert.equal(await button.getAttribute('aria-pressed'),'true')
  assert.equal(await zoom.textContent(),'200%')
  await f.getByRole('button',{name:'复位',exact:true}).click()
  assert.equal(await zoom.textContent(),'100%')
}
