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

test('SVG clipping is scoped, typed and rechecked after state updates',async t=>{
  const def='<clipPath id="mask"><rect width="20" height="40" transform={"rotate("+n+")"}/></clipPath>'
  const ref='<g clip-path="url(#mask)"><rect width="40" height="40"/></g>'
  const setup='@js\nconst [n,set]=useState(5)\n@end\n<Slider value={n} label="转角" onChange={set}/>\n'
  const drawing=scene('<defs>'+def+'</defs>'+ref)
  const app=await run(t,setup+drawing+'\n'+drawing.replace('clip-path','clipPath'))
  assert.deepEqual(app.nodes('Group').map(n=>n.p.clipPath),['url(#mask)','url(#mask)'])
  assert.equal(app.nodes('ClipPath')[0].k[0].p.transform,'rotate(5)')
  app.change(25)
  assert.equal(app.nodes('ClipPath')[0].k[0].p.transform,'rotate(25)')
  const [root]=app.nodes('Scene'), [defs,group]=root.k
  for(const bad of ['url(#other)','url(https://example.org/#mask)','url(#mask) red','circle(20%)'])
    assert.throws(()=>validateTree([{...root,k:[defs,{...group,p:{clipPath:bad}}]}]))
  for(const body of [
    drawing+'\n'+scene(ref),drawing.replace('clip-path','fill'),
    drawing.replace('clip-path="url(#mask)"','clipPath="url(https://example.org/#mask)"'),
    drawing.replace('width="20"','clipPath="url(#mask)" width="20"'),
    scene('<defs><marker id="mask"><circle r="4"/></marker></defs>'+ref),
    scene('<defs><linearGradient id="mask"><stop offset="0"/></linearGradient></defs>'+ref)
  ])assert.ok((await run(t,setup+body)).fault,body)
})

test('local font lists accept both spellings and never load CSS resources',async t=>{
  const app=await run(t,scene(`<g font-family="system-ui, sans-serif">
    <text fontFamily="'PingFang SC', 微软雅黑, sans-serif">流速</text>
  </g>`))
  assert.equal(app.nodes('Group')[0].p.fontFamily,'system-ui, sans-serif')
  assert.equal(app.nodes('Label')[0].p.fontFamily,"'PingFang SC', 微软雅黑, sans-serif")
  for(const val of ['url(https://example.org/x)','var(--x)','A;color:red','', 'one,,two', 'X'.repeat(257)])
    assert.equal((await run(t,scene('<text font-family={'+JSON.stringify(val)+'}>甲</text>'))).fault,'PROP')
  assert.throws(()=>compile(scene('<text fontFamily="serif" font-family="sans-serif">甲</text>')),{code:'PROP'})
})

test('paint servers and arrowheads are typed and scoped to a single scene',async t=>{
  const gradient='<linearGradient id="light" x1="0%" x2="100%"><stop offset="25%" stop-color="accent" stop-opacity="60%"/><stop offset="1" stopColor="body"/></linearGradient>'
  const tip='<marker id="tip" viewBox="0 0 10 10" orient="auto"><path d="M0 0L10 5 0 10Z" fill="accent"/></marker>'
  const ref='<line x2="30" stroke="url(#light)" marker-end="url(#tip)"/>'
  const image=scene(ref+'<defs>'+gradient+tip+'</defs>')
  const app=await run(t,image+'\n\n'+image)
  assert.deepEqual(app.nodes('Marker')[0].p.viewBox,[0,0,10,10])
  assert.equal(app.nodes('Line')[1].p.markerEnd,'url(#tip)')
  assert.equal(app.nodes('Stop')[0].p.offset,0.25)
  assert.equal(app.nodes('Stop')[0].p.stopOpacity,0.6)
  assert.equal(app.nodes('LinearGradient')[0].p.x2,'100%')
  for(const invalid of [
    image+'\n\n'+scene(ref),
    scene('<defs>'+gradient+gradient+'</defs>'),
    scene('<defs>'+gradient+'</defs><line x2="30" markerEnd="url(#light)"/>'),
    scene('<defs>'+tip+'</defs><circle r="2" fill="url(#tip)"/>'),
    scene('<defs>'+tip.replace('fill="accent"','marker-start="url(#tip)"')+'</defs>'),
    scene('<line x2="30" marker-end="url(https://example.org/#tip)"/>'),
    scene('<line x2="30" stroke="url(#tip) red"/>')
  ])assert.ok((await run(t,invalid)).fault,invalid)
  const expensive=tip.replace('M0 0L10 5 0 10Z','M0 0'+'L1 2'.repeat(240))
  assert.equal((await run(t,scene('<defs>'+expensive+'</defs><path marker-mid="url(#tip)" d="M0 0'+'L1 2'.repeat(240)+'"/>'))).fault,'BUDGET')
})

test('a locally named Stop still works next to SVG stops',async t=>{
  const app=await run(t,'@js\nfunction Stop(){return <Text>起点</Text>}\n@end\n\n<Stop/>\n\n'+
    scene('<defs><radialGradient id="sky"><stop offset="1"/></radialGradient></defs>'))
  assert.equal(app.nodes('Text').length,1)
  assert.equal(app.nodes('Stop').length,1)
})

test('SVG text runs and local artwork follow updates, including inside user components',async t=>{
  const body=`@js
const [n,change]=useState(5)
function Note(){return <tspan font-weight="bold" dx=".3em">{n}</tspan>}
@end

<Slider label="数量" value={n} onChange={change}/>
<Scene alt="波纹" viewBox="0 0 100 60">
  <g onPress={()=>change(10)}>
    <use xlinkHref="#icon" width="20px" height="20" x={n}/>
    <text><textPath href="#wave" startOffset="50%">数量<Note/></textPath></text>
  </g>
  <rect width="80" height="30" fill="url(#tile)" mask="url(#fog)"/>
  <defs>
    <path id="wave" d="M0 15Q50 0 100 15"/>
    <symbol id="icon" viewBox="0 0 12 12"><g><circle r="3"/></g></symbol>
    <pattern id="tile" width="10%" height="10%" patternTransform={"rotate("+n+")"}><circle r="1"/></pattern>
    <mask id="fog" mask-type="alpha"><rect width="80" height="30" fill="url(#fade)"/></mask>
    <linearGradient id="fade"><stop offset="1" stop-opacity=".5"/></linearGradient>
  </defs>
</Scene>`
  const app=await run(t,body)
  assert.equal(app.nodes('Group')[0].p.label,'数量5')
  assert.deepEqual(app.nodes('SvgUse')[0].p,{href:'#icon',x:5,width:20,height:20})
  assert.equal(app.nodes('TextPath')[0].p.startOffset,'50%')
  assert.equal(app.nodes('Mask')[0].p.maskType,'alpha')
  const [stamp]=app.nodes('Pattern')
  app.change(12)
  assert.equal(app.nodes('Pattern')[0].id,stamp.id)
  assert.equal(app.nodes('Pattern')[0].p.patternTransform,'rotate(12)')
  assert.equal(app.nodes('Group')[0].p.label,'数量12')
  assert.deepEqual(app.nodes('TSpan')[0].k,[12])
  const [label]=(await run(t,scene('<text><tspan>a*{5}*b</tspan></text>'))).nodes('TSpan')
  assert.equal(label.k.join(''),'a*5*b')
})

test('local references remain typed, non-recursive, bounded and confined to a single drawing',async t=>{
  const defs='<defs><g id="test"><circle r="2"/></g></defs>'
  const use='<use href="#test"/>'
  const good=await run(t,scene(use+defs)+'\n'+scene(defs+use))
  const [root]=good.nodes('Scene')
  const [copy,resources]=root.k
  for (const href of ['#missing','https://example.invalid/#test','#test?','data:,nothing','url(#test)']) {
    const tree=[{...root,k:[{...copy,p:{href}},resources]}]
    assert.throws(()=>validateTree(tree),{code:'PROP'})
    assert.equal((await run(t,scene(defs+'<use {...{href:'+JSON.stringify(href)+'}}/>'))).fault,'PROP')
  }
  assert.ok((await run(t,scene(defs)+'\n'+scene(use))).fault)
  for(const bad of [
    '<g onPress={()=>0} label="非法" id="test"><circle r="1"/></g>',
    '<symbol id="test"><g><use href="#test"/></g></symbol>',
    '<pattern id="test" width="1" height="1"><circle r="1" fill="url(#test)"/></pattern>',
    '<mask id="test"><g mask="url(#test)"/></mask>',
    '<path id="test" d="M0 0"/><path id="test" d="M0 0"/>'
  ]) assert.ok((await run(t,scene('<defs>'+bad+'</defs>'))).fault,bad)
  for(const bad of [
    '<text><textPath href="#test">甲</textPath></text>',
    '<circle r="3" mask="url(#test)"/>','<path d="M0 0" fill="url(#test)"/>',
    '<use {...{href:"#test",style:"color:red"}}/>'
  ])assert.ok((await run(t,scene(defs+bad))).fault,bad)
  for(const bad of ['<tspan>甲</tspan>','<text><tspan><g/></tspan></text>',
    '<text><tspan onClick={()=>1}/></text>','<defs><symbol id="q"><script/></symbol></defs>'])
    assert.throws(()=>compile(scene(bad)))
  const expensive='<defs><path id="test" d="M0 0'+'L1 1'.repeat(300)+'"/></defs>'
  assert.equal((await run(t,scene(expensive+use.repeat(170)))).fault,'BUDGET')
  const text='<defs><symbol id="test"><text>'+'字'.repeat(600)+'</text></symbol></defs>'
  assert.equal((await run(t,scene(text+use.repeat(90)))).fault,'BUDGET')
})

test('pass through SVG percentages without broadening action coordinates or lengths',async t=>{
  const app=await run(t,scene(`
    <rect x="15%" width="70%" height="100%" rx="4%"/>
    <line x1="5%" x2="95%" y1="80%" y2="80%"/>
    <text x="50%" y="20"><tspan dy=".4em">图</tspan></text>
  `))
  assert.deepEqual(app.nodes('Rect')[0].p,{at:['15%',0],size:['70%','100%'],rx:'4%'})
  assert.deepEqual(app.nodes('Line')[0].p.b,['95%','80%'])
  assert.deepEqual(app.nodes('Label')[0].p.at,['50%',20])
  for(const bad of ['<rect width="-1%" height="10%"/>','<rect width="100%px" height="20"/>',
    '<line x1="1000001%"/>','<text x="50% foo"/>'])
    assert.equal((await run(t,scene(bad))).fault,'PROP',bad)
  const [root]=app.nodes('Scene'),[rect]=root.k
  assert.throws(()=>validateTree([{...root,k:[{...rect,links:{at:'d1'}}]}]),{code:'PROP'})
})

test('a streaming layer can reference later defs, even before the first published frame',async t=>{
  const drawing='<Scene alt="轨迹" viewBox="0 0 100 60">\n  <g><use href="#a"/></g>\n'
  const defs='  <defs><circle id="a" r="5"/></defs>\n</Scene>'
  const head='@js\nconst [n,set]=useState(0)\n@end\n<Press onPress={()=>set(n+1)}>{n}</Press>\n\n'
  for (const start of ['',head]) {
    const log=[]
    const app=await createRuntime(wasm,m=>log.push(m))
    t.after(app.dispose)
    const frame=()=>log.findLast(m=>m.type==='frame')?.frame
    const ack=()=>app.receive({type:'ack',frameRev:frame().frameRev})
    let rev=0
    const append=(body,phase='open')=>app.receive({type:'source',sourceRev:++rev,body:start+body,phase})
    if(start){append('');ack()}
    const first=frame()
    append(drawing)
    assert.equal(log.at(-1).type,'idle')
    assert(!log.at(-1).partial)
    assert.equal(frame(),first)
    if(start){
      app.receive({type:'event',event:{kind:'onPress',target:first.tree[0].id,seq:1}})
      ack()
    }
    append(drawing+defs,'closed')
    assert(!log.some(m=>m.type==='fault'||m.partial))
    assert([...validateTree(frame().tree).values()].some(n=>n.tag==='SvgUse'))
    if(start)assert.deepEqual(frame().tree[0].k,[1])
  }
  assert.equal((await run(t,drawing+'</Scene>')).fault,'PROP')
})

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
    '<svg/>','<foreignObject/>','<use href="#node" onload="x"/>','<path d="M0 0" style="fill:red"/>',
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

test('intrinsic SVG dimensions define a coordinate system unless an explicit viewBox wins',async t=>{
  for (const source of [
    '<svg aria-label="图" width="120px" height="60"/>',
    '<Scene alt="图" width={120} {...{height:60}}/>',
    '<Scene alt="图" width="100%" height="auto" viewBox="0 0 120 60"/>',
    '<svg aria-label="图" viewBox="0 0 120 60" width={240} height={120}/>'
  ]){
    assert.deepEqual((await run(t,source)).nodes('Scene')[0].p,{box:[0,0,120,60],alt:'图'})
  }
  for(const dims of ['width="100%" height="20"','width="100" height="0"','viewBox="0 0 40 30" width="bad"']){
    assert.equal((await run(t,'<Scene alt="图" '+dims+'/>')).fault,'PROP')
  }
  assert.throws(()=>compile('<Scene alt="图" height="40"/>'),/width.*height.*viewBox/)
  const illustration='<Scene alt="插图">\n<circle cx="80" cy="-10" r="30"/>\n'
  assert.equal(compile(illustration,'open'),null)
  assert.equal((await run(t,illustration+'</Scene>')).nodes('Scene')[0].p.box,undefined)
  const movable='<Scene alt="拖动"><Handle value={[2,3]} label="点" onChange={()=>{}}/></Scene>'
  assert.equal((await run(t,movable)).fault,'BOUNDS')
  assert.equal((await run(t,movable.replace('<Scene ','<Scene width="60" height="80" '))).fault,undefined)
})

test('plain drawing leaves preserve typed keys, text and point links when inspection changes',async t=>{
  const app=await run(t,`@js
const [n,set]=useState(0)
const [p,move]=useState([16,32])
const d=useDrag(p,{label:"位置",onCommit:move})
const rows=[{id:0},{id:"0"},{id:"0|Line|number0"}]
const index=useInspect(rows,"id")
@end

<Slider label="顺序" value={n} onChange={set}/>

<Scene viewBox="0 0 100 60" alt="多层图">
  {(n?rows.slice().reverse():rows).map(({id},i)=><circle key={id} cx={8+i*12} cy="12" r="2" {...(n?index.bind(id):{})}/>)}
  <line a={d.point} b={[40,38]}/>
  <circle r={4} {...d.bind}/>
  <text x="8" y="52"><tspan>第 {n} 次</tspan></text>
</Scene>`)
  const circles=()=>app.nodes('Circle').slice(0,3)
  const ids=circles().map(c=>c.id)
  assert.equal(new Set(ids).size,3)
  const handle=app.nodes('Circle').at(-1)
  for(const n of [1,0]){
    app.change(n)
    assert.deepEqual(circles().map(c=>c.id),n?ids.slice().reverse():ids)
    assert(circles().every(c=>n?c.events.includes('seek'):!c.events.length))
    assert.equal(app.nodes('Line')[0].links.a,handle.drag.id)
    assert.equal(app.nodes('TSpan')[0].k.join(''),'第 '+n+' 次')
  }
  for(const [body,code] of [
    ['<circle key={1} r={3}/><circle key={1} r={4}/>','KEY'],
    ['<circle {...{onPress:undefined}} r={3}/>','PROP'],
    ['<line {...{strokeWidth:NaN}}/>','PROP']
  ])assert.equal((await run(t,scene(body))).fault,code)
})

test('SVG titles supply accessible names and only parent-local opacity timelines are accepted',async t=>{
  const attrs='attributeName="opacity" values="0;.5;1" dur="1.5s" repeatCount="indefinite"'
  const draw=s=>scene('<g onPress={()=>{}} style={{cursor:"pointer"}}><title>夜间</title>'+
    '<circle r={4}><animate '+s+'/></circle></g>')
  const app=await run(t,draw(attrs))
  assert.equal(app.nodes('Group')[0].p.label,'夜间')
  assert.equal(app.nodes('SvgAnimate')[0].p.values,'0;.5;1')
  const root=app.nodes('Scene')[0]
  for (const p of [{attributeName:'href'},{href:'#x'},{values:'0;url(#x)'},{onbegin:'run()'},
    {attributeName:'onload'}, {dur:'click+2s'}, {dur:'0s'}, {repeatCount:-1}, {values:'1;1.01'},
    {values:'0;0;'.repeat(40)+'0'}, {values:'0;;1'}]) {
    const copy=structuredClone(root)
    Object.assign(copy.k[0].k[1].k[0].p,p)
    assert.throws(()=>validateTree([copy]),{code:'PROP'})
  }
  for(const style of ['{cursor:"url(#x)"}','{cursor:"pointer",fill:"red"}','"cursor:pointer"'])
    assert.equal((await run(t,draw(attrs).replace('{cursor:"pointer"}',style))).fault,'PROP')
  for(const s of ['href="#x"', 'begin="click"', 'onend="f()"','style={{opacity:1}}'])
    assert.throws(()=>compile(draw(attrs+' '+s)),{code:'PROP'})
  assert.equal((await run(t,draw(attrs.replace('opacity','href')))).fault,'PROP')
  assert.equal((await run(t,scene('<defs><circle id="x" r="3"><animate '+attrs+'/></circle></defs>'))).fault,'PROP')
  assert.throws(()=>compile(draw(attrs).replace('夜间','<g/>')),{code:'CHILD'})
})
