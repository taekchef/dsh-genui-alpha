const assert=require('node:assert/strict')

exports.source=`@js
const [reverse,swap]=useState(false)
const [detail,toggle]=useState(false)
const [p,save]=useState([130,80])
const drag=useDrag(p,{label:"端点",onCommit:save})
const order=reverse?["乙","甲"]:["甲","乙"]
function Card({name}) {
  return <Surface tone="subtle" pad="sm"><Text>{name}</Text></Surface>
}
@end

<Row>
  <Press onPress={()=>swap(!reverse)}>交换位置</Press>
  <Press selected={detail} onPress={()=>toggle(!detail)}>显示说明</Press>
</Row>

<Grid animate columns={2} min={90}>
  <Theme accent="teal">{order.map(name=><Card key={name} name={name}/>)}</Theme>
</Grid>

<Scene animate alt="图形随顺序改变" viewBox="0 0 260 104">
  <g transform={reverse?"translate(170 12)":"translate(10 12)"}>
    <rect width={80} height={36} rx={8} fill="accent" opacity={.16}/>
    <text x={40} y={24} textAnchor="middle">甲</text>
  </g>
  <circle cx={reverse?50:210} cy={30} r={12} fill="accent"/>
  <circle cx={p[0]} cy={p[1]} r={6} {...drag.bind} fill="muted"/>
</Scene>

<Row distribute="equal">{order.map(name=><Card key={name} name={name}/>)}</Row>

{detail && "甲乙在不同容器中使用同一个顺序。"}`

exports.verify=async(page,f)=>{
  const root=f.locator('#root')
  const swap=f.getByRole('button',{name:'交换位置'})
  // Record real animations right after commit, before even a slow CI machine
  // can miss a short transition. Pause the first layout move mid-flight.
  await root.evaluate(el=>{
    const animated=el.querySelector('.grid')
    el.log=[]
    new MutationObserver(()=>{
      const moves=animated.getAnimations({subtree:true})
      const svg=el.querySelector('.scene').getAnimations({subtree:true})
      const idle=el.querySelectorAll('.row')[1].getAnimations({subtree:true})
      if(!el.log.length)el.initialMoves=moves
      if(!el.log.length)for(const a of moves){
        a.pause()
        a.currentTime=a.effect.getTiming().duration/2
      }
      el.log.push({moves:moves.length,idle:idle.length,svg:svg.map(a=>a.transitionProperty)})
    }).observe(el.querySelector('.scene g'),{attributes:true,attributeFilter:['transform']})
  })
  const record=async i=>{
    await page.frames()[1].waitForFunction(i=>document.querySelector('#root').log.length>i,i)
    return root.evaluate((el,i)=>el.log[i],i)
  }
  await swap.click()
  const first=await record(0)
  assert.equal(first.moves,2)
  assert.equal(first.idle,0)
  assert(first.svg.includes('transform') && first.svg.includes('cx'))
  await f.getByRole('button',{name:'显示说明'}).click()
  await f.getByText('甲乙在不同容器中').waitFor()
  assert(await root.evaluate(el=>el.initialMoves.every(a=>a.playState==='paused')))
  await swap.click()
  assert.equal((await record(1)).moves,2)
  await page.emulateMedia({reducedMotion:'reduce'})
  try {
    await swap.click()
    assert.deepEqual(await record(2),{moves:0,idle:0,svg:[]})
  } finally {await page.emulateMedia({reducedMotion:'no-preference'})}
  const grip=f.getByRole('button',{name:/端点/})
  await grip.press('Shift+ArrowRight')
  await f.locator('.grip[cx="140"]').waitFor()
  assert(await root.evaluate(el=>Array.from(el.querySelectorAll('.scene circle[cx="140"]'))
    .every(node=>node.getAnimations().length===0)))
  assert.deepEqual(await page.evaluate(()=>statusLog.events.map(e=>e.kind)),
    ['onPress','onPress','onPress','onPress','onCommit'])
}
