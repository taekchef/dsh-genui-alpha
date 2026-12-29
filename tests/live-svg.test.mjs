import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fences } from '../src/client/markdown.js'
import { compile } from '../src/live/compiler.js'
import { createRuntime } from '../src/live/runtime.js'
import { segments, validateTree } from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
const scene=contents=>'<Scene viewBox="0 0 100 60" alt="示意图">'+contents+'</Scene>'

test('a shared boolean annotation policy leaves SVG geometry alone',async t=>{
  const app=await run(t,scene('<line x2={4} y2={2} adaptive={false}/><circle r={3} adaptive/>'))
  assert.deepEqual(app.nodes('Line')[0].p.b,[4,2])
  assert.equal(app.nodes('Circle')[0].p.r,3)
  assert.equal((await run(t,scene('<line x2={4} y2={2} adaptive="off"/>'))).fault,'PROP')
})

async function run(t,body) {
  let frame,fault,seq=0
  const app=await createRuntime(wasm,m=>{
    if (m.type==='frame') frame=m.frame
    if (m.type==='fault') fault=m.code
  })
  t.after(app.dispose)
  app.receive({type:'source',body,phase:'closed',sourceRev:1})
  return {
    get fault(){return fault},
    nodes(tag) {
      assert.equal(fault,undefined)
      return [...validateTree(frame.tree).values()].filter(n=>n.tag===tag)
    },
    change(value) {
      const target=this.nodes('Slider')[0].id
      app.receive({type:'ack',frameRev:frame.frameRev})
      app.receive({type:'event',event:{target,kind:'onChange',value,seq:++seq}})
      assert.equal(this.nodes('Slider')[0].p.value,value)
    }
  }
}

test('SVG in MDX, mapped JSX and spread attributes converges on the same bounded Scene props',async t=>{
  const app=await run(t,`@js
const style = {'stroke-width':'1.5', strokeLinecap:'round', strokeDasharray:'5, 4'}
function Tick({y}) {return <line y1={y} x2="25" y2={y} {...style}/>}
@end

<Scene viewBox="0 0 100 60" alt="刻度">
  <g transform="translate(-1 3) scale(.9)" stroke="accent" opacity="0.6">
    {[5,12].map(y=><Tick key={y} y={y}/>)}
    <Line a={[0,5]} b={[25,5]} width={1.5} stroke-linecap="round" stroke-dasharray={[5,4]}/>
    <polyline points="1,2 3,4 5,6" fill="none" stroke="#5678"/>
    <circle cx="15" cy={20} r="3.5" fill="rgb(20 60 90 / 80%)"/>
    <rect width="50" height={20} rx="4" strokeWidth="1.5"/>
    <Rect at={[0,0]} size={[50,20]} rx={4} width={1.5}/>
    <text x="8" y={7} font-size="12" text-anchor="end" fontWeight="600" dominantBaseline="middle">刻度</text>
    <Label at={[8,7]} anchor="end" fontSize={12} font-weight={600} dominant-baseline="middle">刻度</Label>
  </g>
</Scene>`)
  assert.deepEqual(app.nodes('Scene')[0].p.box,[0,0,100,60])
  assert.equal(app.nodes('Group')[0].p.opacity,.6)
  const lines=app.nodes('Line')
  assert.deepEqual(lines[0].p,{a:[0,5],b:[25,5],strokeWidth:1.5,strokeLinecap:'round',strokeDasharray:[5,4]})
  assert.deepEqual(lines[0].p,lines[2].p)
  assert.deepEqual(app.nodes('Polyline')[0].p.points,[[1,2],[3,4],[5,6]])
  assert.deepEqual(app.nodes('Circle')[0].p.at,[15,20])
  for (const tag of ['Rect','Label']) {
    const [svg,live]=app.nodes(tag)
    assert.deepEqual(svg.p,live.p)
  }
})

test('an accessible svg uses the Scene path and resolves common SVG units only on lengths',async t=>{
  const app=await run(t,`@js
const [p,setP]=useState([25,20])
const drag=useDrag(p,{label:"光斑",onCommit:setP})
const dims={rx:'8px',ry:'4px'}
@end
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60" aria-label="投影">
  <ellipse {...dims} cx="25px" {...drag.bind} stroke="body" stroke-width="1.5px"/>
  <text x="5px" y="10" dy=".35em" font-size="12px">光斑</text>
  <line x2="10px" stroke-dasharray="2px 3px" />
</svg>`)
  assert.deepEqual(app.nodes('Scene')[0].p,{box:[0,0,100,60],alt:'投影'})
  const [spot]=app.nodes('Ellipse')
  assert.deepEqual(spot.p,{at:[25,20],rx:8,ry:4,stroke:'body',strokeWidth:1.5})
  assert.equal(spot.drag.label,'光斑')
  assert.deepEqual(app.nodes('Label')[0].p,{at:[5,10],dy:'.35em',fontSize:12})
  assert.deepEqual(app.nodes('Line')[0].p.strokeDasharray,[2,3])
  assert.equal((await run(t,'<svg viewBox="0 0 10 10" aria-label="a" {...{xmlns:"other"}}/>')).fault,'PROP')
  for(const bad of ['<svg viewBox="0 0 10 10"/>','<svg viewBox="0 0 10 10" alt="a" aria-label="b"/>',
    '<svg aria-label="a" viewBox="0 0 10 10" onload="run()"/>',
    scene('<svg aria-label="a" viewBox="0 0 10 10"/>')])assert.throws(()=>compile(bad))
  for(const bad of ['<ellipse rx="-1px" ry="12"/>','<ellipse rx="4" ry="1e9px"/>',
    '<text dy="1empx">a</text>','<text dx="url(#a)">a</text>','<g transform="translate(5px)"/>',
    '<line opacity="1px"/>'])assert.equal((await run(t,scene(bad))).fault,'PROP')
})

test('SVG accepts only none for pointer-events, including in expressions and spreads',async t=>{
  const app=await run(t,scene(`
    <g pointerEvents="none">
      <line x2="4" pointer-events={"none"}/>
      <text {...{"pointer-events":"none"}}>装饰</text>
    </g>
  `))
  for(const tag of ['Group','Line','Label'])assert.equal(app.nodes(tag)[0].p.pointerEvents,'none')
  const [root]=app.nodes('Scene'),[group]=root.k
  for(const value of ['auto','all','none;fill:red','var(--mode)',true]){
    const body=scene('<g {...{"pointer-events":'+JSON.stringify(value)+'}}/>')
    assert.equal((await run(t,body)).fault,'PROP')
    const bad={...group,p:{pointerEvents:value}}
    assert.throws(()=>validateTree([{...root,k:[bad]}]),{code:'PROP'})
  }
  assert.throws(()=>compile(scene('<g pointerEvents="none" pointer-events="none"/>')),{code:'PROP'})
})

test('polygon keeps its closed shape through mapped JSX, point updates and inspection',async t=>{
  const app=await run(t,`@js
const [x,change]=useState(20)
const rows=[{id:"a"}]
const at=useInspect(rows,"id")
@end

<Slider label="底边" value={x} onChange={change} min={10} max={60}/>
<Scene alt="三角形" viewBox="0 0 100 60">
  <polygon points="2,4 8,4 2,9" stroke-width="1.5" stroke="accent"/>
  {rows.map(r=><polygon key={r.id} points={[[10,5],[x,55],[10,55]]} {...at.bind(r.id)}/>)}
</Scene>`)
  const [fixed,triangle]=app.nodes('Polygon')
  assert.deepEqual(fixed.p,{points:[[2,4],[8,4],[2,9]],strokeWidth:1.5,stroke:'accent'})
  assert.equal(triangle.p.inspect.item,'a')
  app.change(50)
  const updated=app.nodes('Polygon')[1]
  assert.equal(updated.id,triangle.id)
  assert.deepEqual(updated.p.points,[[10,5],[50,55],[10,55]])
})

test('polygon shares the scene point budget and cannot bypass SVG validation',async t=>{
  const shape='<polygon points="0,0 4,4 0,4"/>'
  assert.throws(()=>compile(shape),{code:'CHILD'})
  assert.throws(()=>compile(scene('<polygon points="0,0 4,4 0,4" onclick="run()"/>')),{code:'PROP'})
  assert.equal((await run(t,scene('<polygon points="0,0 4,4 0"/>'))).fault,'PROP')
  const app=await run(t,scene(shape+'<polyline points="1,1 3,3"/>'))
  const [root]=app.nodes('Scene'),[polygon,line]=root.k
  const tree=points=>[{...root,k:[{...polygon,p:{points}},line]}]
  assert.throws(()=>validateTree(tree([[0,0],[1e9,4],[4,0]])))
  const points=Array(8190).fill([0,0])
  validateTree(tree(points))
  assert.throws(()=>validateTree(tree([...points,[0,1]])),/图形点数/)
})

test('positioned SVG text follows its group, point labels keep centering by default',async t=>{
  const app=await run(t,scene(`
  <g font-size="12" textAnchor="end">
    <text x="48" y="16">甲</text>
    <text x="48" y="28" text-anchor="start">乙</text>
  </g>
  <Label at={[48,40]}>丙</Label>
`))
  assert.deepEqual(app.nodes('Group')[0].p,{fontSize:12,textAnchor:'end'})
  assert.deepEqual(app.nodes('Label').map(n=>n.p.textAnchor),[undefined,'start','middle'])
})

test('SVG path data counts repeated commands, compact flags, smooth curves and arcs',()=>{
  assert.equal(segments('M0,0a12 8 0 0110 15 3 4 25 1 0-3.5.5z'),4)
  assert.equal(segments('m1e1 20C1 2 3 4 5 6s1 2 3 4 5 6 7 8 Q1 1 3 3T9 8 7 6'),7)
  for (const d of [
    'M0 0A-1 1 0 0 0 1 1','M0 0A1 1 0 2 1 2 3','M0 0a1 1 0 0 +1 2 3',
    'M0 0A1 1 0 0 1 2','M0 0S3 4','M0 0T1 1,,3 3','M0 0Z1 1','M0 0a1 2 3 0 1 1e99 9',
    'M0 0'+'a1 2 0 0 1 5 5'.repeat(8192)
  ]) assert.throws(()=>segments(d))
})

test('SVG cannot opt into DOM attributes, URL paints, duplicate aliases or transformed drag links',async t=>{
  for (const bad of [
    '<svg/>','<foreignObject/>','<use href="#node"/>','<path d="M0 0" style="fill:red"/>',
    '<path d="M0 0" onclick="run()"/>','<path d="M0 0" stroke-width="2" strokeWidth={1}/>',
    '<rect at={[0,0]} x={4} y={1} width={5} height={5}/>'
  ]) assert.throws(()=>compile(scene(bad)))
  assert.throws(()=>compile('<path d="M0 0"/>'),{code:'CHILD'})
  const spread=await run(t,scene('<path d="M1 1" {...{"stroke-width":2}} strokeWidth={3}/>'))
  assert.equal(spread.fault,'PROP')
  const drag=await run(t,`@js
const [p,set]=useState([20,20])
const d=useDrag(p,{label:"端点",onCommit:set})
@end

<Scene viewBox="0 0 100 60" alt="端点"><circle at={d.point} r="5" {...d.bind} transform="translate(2)"/></Scene>`)
  assert.equal(drag.fault,'PROP')
  const app=await run(t,scene('<path d="M0 0L1 2" stroke="currentColor"/>'))
  const root=app.nodes('Scene')[0], path=root.k[0]
  for (const patch of [
    {stroke:'url(#x)'},{fill:'url(https://example.invalid)'},{fill:'var(--color)'},{href:'#x'},
    {style:{}},{onClick:1},{opacity:2},{strokeWidth:-1},{strokeDasharray:[1,-1]},
    {transform:'scale(1) url(#x)'},{transform:'rotate(4 3)'},{transform:'translate(1e99)'}
  ]) {
    const bad={...path,p:{...path.p,...patch}}
    assert.throws(()=>validateTree([{...root,k:[bad]}]))
  }
})

test('a drawing can inherit its theme, choose literal pairs or keep its own exact typography',async t=>{
  const app=await run(t,`<Scene viewBox="0 0 120 60" alt="精确制图" adaptive={false}>
  <g color="accent" fill="currentColor">
    <line x2="120" stroke="rule" vector-effect="non-scaling-stroke"/>
    <rect width="50" height="20" fill="light-dark(rgb(0, 40, 50), #eee)"/>
    <text x="3" y="15" font-size="10" fill="light-dark(white, #111)">标签</text>
  </g>
</Scene>`)
  const root=app.nodes('Scene')[0],group=root.k[0]
  assert.equal(root.p.adaptive,false)
  assert.equal(group.p.color,'accent')
  assert.equal(group.k[0].p.vectorEffect,'non-scaling-stroke')
  assert.equal(group.k[1].p.fill,'light-dark(rgb(0, 40, 50), #eee)')
  for(const p of [{color:'light-dark(red, var(--x))'},{stroke:'light-dark(url(#id),red)'},
    {fill:'light-dark(blue,red);color:green'},{fill:'light-dark(a,b,c)'},
    {fill:'light-dark(blue,light-dark(red,green))'},{vectorEffect:'fixed-position'}]){
    assert.throws(()=>validateTree([{...root,k:[{...group,p:{...group.p,...p}}]}]))
  }
})

test('original first answers keep rendering as their sliders change',async t=>{
  for (const id of ['02','08']) {
    const file=new URL('../docs/plans/genui-14/answers/'+id+'.md',import.meta.url)
    const answer=await readFile(file,'utf8').catch(e=>{if (e.code!=='ENOENT') throw e})
    if (!answer) return t.skip('Private answer corpus is absent')
    const app=await run(t,fences(answer).find(f=>f.live).body)
    if (id==='02') {
      assert.equal(app.nodes('Label')[0].p.fontSize,14)
      for (const value of [0,42,90,180,270,360]) {
        app.change(value)
        assert.ok(app.nodes('Path').some(n=>n.p.d.includes(' A ')))
      }
    } else {
      assert.deepEqual(app.nodes('Line')[2].p.strokeDasharray,[5,4])
      const start=app.nodes('Polyline')[0].p.points.at(-1)
      for (const value of [30,40]) {
        app.change(value)
        assert.notDeepEqual(app.nodes('Polyline')[0].p.points.at(-1),start)
      }
    }
  }
})
