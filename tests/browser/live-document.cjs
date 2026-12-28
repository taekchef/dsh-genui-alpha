const assert=require('node:assert/strict')

exports.source=String.raw`const [n,save]=useState(3)
const total=2*n
<Stack>
<Slider label="数量" value={n} min={1} max={8} onChange={save}/>

总价 **{total} 元**。

</Stack>

\[
\text{总价} = 2 \times n
\]

| 项目 | 单价 | 数量 | 合计 |
| :-- | --: | --: | --: |
| 订单 | 2 元 | {n} | **{total} 元** |

单价是 \(2\) 元。无效公式 \(\notARealCommand{123}\) 保留原文。`

exports.exercise=async(page,f)=>{
  assert.equal(await f.locator('math').count(),2)
  assert.equal(await f.locator('math mtext').first().textContent(),'总价')
  assert.equal(await f.locator('.formula').last().textContent(),'\\notARealCommand{123}')
  assert.equal(await f.locator('tbody td').last().innerText(),'6 元')
  assert.equal(await f.locator('thead th').count(),4)
  assert.equal(await f.locator('tbody td').last().evaluate(n=>getComputedStyle(n).textAlign),'right')
  await f.locator('input[type=range]').press('ArrowRight')
  await f.locator('tbody td').last().getByText('8 元',{exact:true}).waitFor({timeout:2200})
  assert.equal(await f.locator('.stack .txt').last().innerText(),'总价 8 元。')
}
