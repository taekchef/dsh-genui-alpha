const assert=require('node:assert/strict')

exports.source=`@js
const [limits,set]=useState([25,75])
const [count,add]=useState(0)
@end
<RangeSlider label="显示范围" value={limits} onChange={set}/>

<Scene alt="裁剪区域" viewBox="0 0 100 36">
  <defs>
    <clipPath id="area"><rect x={limits[0]} width={limits[1]-limits[0]} height={36}/></clipPath>
  </defs>
  <g clipPath="url(#area)" onPress={()=>add(count+1)}>
    <rect width={100} height={36} fill="soft"/>
    <text x={50} y={20} textAnchor="middle" font-size={6} font-family="system-ui, sans-serif">计数</text>
  </g>
</Scene>
<Text>记录了 <strong>{count}</strong> 次</Text>`

exports.exercise=async(page,f)=>{
  const svg=f.locator('svg[aria-label="裁剪区域"]')
  const group=svg.getByRole('button',{name:'计数'})
  const thumb=i=>f.getByRole('slider',{name:'显示范围'+i+'限'})
  const hit=()=>group.evaluate(g=>{
    const at=x=>{
      const p=new DOMPoint(x,10).matrixTransform(g.getScreenCTM())
      return g.contains(g.ownerDocument.elementFromPoint(p.x,p.y))
    }
    return [at(10),at(50),at(90)]
  })
  assert.deepEqual(await hit(),[false,true,false])
  assert.match(await group.locator('text').evaluate(t=>getComputedStyle(t).fontFamily),/system-ui/)
  await group.click()
  await f.locator('strong').filter({hasText:/^1$/}).waitFor()
  await thumb('下').press('Home')
  await svg.locator('defs rect[width="75"]').waitFor({state:'attached'})
  await thumb('上').press('End')
  await svg.locator('defs rect[width="100"]').waitFor({state:'attached'})
  assert.deepEqual(await hit(),[true,true,true])
}
