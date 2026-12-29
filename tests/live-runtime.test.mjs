import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { createRuntime } from '../src/live/runtime.js'
import { accepts } from '../src/live/runtime-check.js'
import { validateTree } from '../src/live/validate.js'
import { trackPoint,trackValue,trackStep } from '../src/live/track.js'

const wasm = await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function fragment(t) {
  let seq=0, sourceRev=0
  const messages=[]
  const runtime=await createRuntime(wasm, m=>messages.push(m))
  t.after(runtime.dispose)
  const {receive}=runtime
  return {
    messages,
    get fault() { return messages.find(m=>m.type==='fault') },
    get frames() { return messages.filter(m=>m.type==='frame').map(m=>m.frame) },
    get last() {
      assert.equal(this.fault,undefined)
      return this.frames.at(-1)
    },
    find(tag) { return [...validateTree(this.last.tree).values()].filter(n=>n.tag===tag) },
    source(body,phase='closed') { receive({type:'source',sourceRev:++sourceRev,phase,body}) },
    ack() { receive({type:'ack',frameRev:this.last.frameRev}) },
    input(node,kind,value,placement) { receive({type:'event',event:{target:node.id,kind,value,seq:++seq},placement}) },
    preview(node,value,frameRev=this.last.frameRev) {
      receive({type:'preview',request:19,target:node.id,value,frameRev})
      const response=messages.at(-1)
      assert.equal(response.type,'preview')
      assert.equal(response.request,19)
      return response.tree && [...validateTree(response.tree).values()]
    },
    dispose:runtime.dispose
  }
}

test('one scalar previews only its own state, including zero, and survives streaming',async t=>{
  const app=await fragment(t)
  const source=`@js
const [a,setA]=useState(4)
const [b,setB]=useState(4)
function Knob({n,set}) {
  return <Handle label="位置" value={n} onChange={set} min={0} max={10} step={0.5}
    from={[10,60]} to={[90,20]}><rect x={-5} y={-6} width={10} height={12}/></Handle>
}
@end

<Scene alt="位置" viewBox="0 0 100 80"><Knob n={a} set={setA}/></Scene>

<Value>{a+b}</Value>

`
  app.source(source,'open')
  const [h]=app.find('Group')
  assert.deepEqual(h.p.at,[42,44])
  assert.equal(trackValue(h.drag.track,[50,40]),5)
  for(const v of [0,10,3.5])assert(accepts(h,'onCommit',v))
  for(const v of [0.1,11,NaN,Infinity,[],null,[50,40],-1])assert(!accepts(h,'onCommit',v))
  app.ack()
  const preview=app.preview(h,0)
  assert.equal(preview.find(n=>n.tag==='Value').k[0],4)
  assert.deepEqual(preview.find(n=>n.drag).p.at,[10,60])
  assert.equal(app.find('Value')[0].k[0],8)
  assert.equal(app.preview(h,5.1),undefined)
  app.input(h,'onCommit',3.5)
  app.ack()
  app.source(source+'<Slider label="同步" min={0} max={10} step={0.5} value={a} onChange={setA}/>')
  assert.equal(app.find('Group')[0].id,h.id)
  assert.equal(app.find('Slider')[0].p.value,3.5)
  assert.equal(app.find('Value')[0].k[0],7.5)
})

test('a drawing origin belongs to the artwork, not the drag scale or its identity',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [v,setV]=useState(2)
const [p,setP]=useState([42,60])
const x=20+v*8
@end
<Scene alt="两种图稿" viewBox="0 0 120 80">
  <Handle label="刻度" value={v} onChange={setV} min={0} max={10}
    from={[20,20]} to={[100,20]} origin={[x,20]}><circle cx={x} cy={20} r={5}/></Handle>
  <Handle label="图章" value={p} onChange={setP} origin={[300,-12]}>
    <rect x="292" y="-16" width="16" height="8"/>
  </Handle>
</Scene>`)
  const [scaled,free]=app.find('Group')
  assert.deepEqual(scaled.drag.origin,[36,20])
  assert.deepEqual(free.p.at,[42,60])
  assert(!free.drag.track)
  assert(!accepts(free,'onCommit',free.drag.origin))
  for(const bad of [null,7,[3],[3,4,5],['32',0],[3,NaN],[0,1e7]]){
    const copy=structuredClone(app.last.tree)
    copy[0].k[0].drag.origin=bad
    assert.throws(()=>validateTree(copy),{code:'PROP'})
  }
  app.ack()
  const draft=app.preview(scaled,6).find(n=>n.id===scaled.id)
  assert.equal(draft.drag.id,scaled.drag.id)
  assert.deepEqual(draft.drag.origin,[68,20])
  assert.deepEqual(draft.p.at,[68,20])
  app.input(free,'onCommit',[19,50])
  const moved=app.find('Group')[1]
  assert.deepEqual(moved.drag.origin,[300,-12])
  assert.deepEqual(moved.p.at,[19,50])
})

test('point handles keep real coordinates distinct from SVG and reject forged ranges',async t=>{
  const app=await fragment(t)
  app.source(`const [p,save]=useState([3,2])

<Scene alt="定位" viewBox="0 0 120 80">
  <Handle label="点" value={p} onChange={save} min={[0,0]} max={[10,5]} step={0.5} from={[10,65]} to={[110,15]}/>
</Scene>

<Value>{p[0]+p[1]}</Value>`)
  const [n]=app.find('Dot'),track=n.drag.track
  assert.deepEqual(n.p.at,[40,45])
  assert.deepEqual(trackValue(track,[-50,0]),[0,5])
  assert.deepEqual(trackValue(track,[38,41]),[3,2.5])
  assert.deepEqual(trackStep(track,track.value,[0,-1]),[3,2.5])
  for(const p of [[-1,0],[0,6],[1.3,0],4,[0,0,0]])assert(!accepts(n,'onCommit',p))
  const bad=structuredClone(app.last.tree)
  bad[0].k[0].p.at[1]++
  assert.throws(()=>validateTree(bad),{code:'PROP'})
  app.ack()
  assert.equal(app.preview(n,[0,3]).find(c=>c.tag==='Value').k[0],3)
  app.input(n,'onCommit',[0,3])
  assert.deepEqual(app.find('Dot')[0].p.at,[10,35])
})

test('free handles and custom callbacks retain the original preview / commit boundary',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [p,set]=useState([30,40])
const [n,write]=useState(0)
@end
<Scene alt="两点" viewBox="0 0 90 80">
  <Handle label="位置" value={p} onChange={set}/>
  <Handle label="计数" value={[20,25]} onChange={()=>write(n+1)}/>
  <Handle label="同一个点" value={p} onChange={q=>set([Math.max(5,q[0]),q[1]])}/>
</Scene>

<Value>{p[0]+n}</Value>`)
  const [first,second,third]=app.find('Dot')
  app.ack()
  assert(!accepts(first,'onCommit',[91,40]))
  assert.equal(app.preview(first,[0,0]).find(n=>n.tag==='Value').k[0],0)
  assert.equal(app.preview(second,[5,1]).find(n=>n.tag==='Value').k[0],30)
  assert.equal(app.preview(third,[2,1]).find(n=>n.tag==='Value').k[0],2)
  assert.equal(app.find('Value')[0].k[0],30)
  app.input(second,'onCommit',[5,1])
  assert.equal(app.find('Value')[0].k[0],31)
  app.ack()
  app.input(third,'onCommit',[2,1])
  assert.equal(app.find('Value')[0].k[0],6)
})

test('a wrapped setter previews only its state even when a second state reused the initial pair',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [p,move]=useState([30,40])
const [other,place]=useState(p)
const d=useDrag(p,{label:"镜像",onCommit:move})
@end

<Scene alt="两点" viewBox="0 0 100 100">
  <Handle label="目标" value={p} onChange={q=>move(q)}/>
  <Handle label="另一个" value={other} onChange={place}/>
  <Circle at={d.point} r={5} {...d.bind}/>
</Scene>

<Value>{p[0]+other[0]}</Value>`)
  const [target,other]=app.find('Dot'),[mirror]=app.find('Circle')
  app.ack()
  for(const node of [target,mirror,other]){
    const draft=app.preview(node,[8,20])
    assert.equal(draft.find(n=>n.tag==='Value').k[0],38)
    assert.deepEqual(draft.filter(n=>n.drag).map(n=>n.p.at[0]),node===other?[30,8,30]:[8,30,8])
  }
  assert.equal(app.find('Value')[0].k[0],60)
  app.input(target,'onCommit',[8,20])
  assert.equal(app.find('Value')[0].k[0],38)
})

test('derived handles preview nested helpers and local math, preserving actions until release',async t=>{
  const app=await fragment(t)
  const source=`@js
const [p,save]=useState({x:2,y:3})
const [saved,remember]=useState(0)
const factor=10
const clamp=(n,hi)=>Math.min(hi,Math.max(n,0))
const decode=q=>({x:clamp(q[0]/factor,8),y:clamp((100-q[1])/factor,7)})
const round=n=>Math.round(n*10)/10
const move=q=>{
  const x=round(q[0]/factor), y=round((100-q[1])/factor)
  save({x,y})
}
@end
<Scene alt="位置" viewBox="0 0 100 100">
  <Handle label="限制" value={[p.x*factor,100-p.y*factor]} onChange={q=>save(decode(q))}/>
  <Handle label="取整" value={[p.x*factor,100-p.y*factor]} onChange={move}/>
</Scene>

<Press onPress={()=>remember(p.x+p.y)}>记录</Press>

<Value>{p.x+p.y+saved}</Value>

`
  app.source(source,'open')
  const [a,b]=app.find('Dot')
  app.ack()
  const value=(node,point)=>app.preview(node,point).find(n=>n.tag==='Value').k[0]
  assert.equal(value(a,[99,0]),15)
  assert.equal(value(b,[23.7,51.2]),2.4+4.9)
  assert.equal(value(b,[0,100]),0)
  // Dropping a preview doesn't rewrite the captured value for other actions.
  app.input(app.find('Press')[0],'onPress')
  assert.equal(app.find('Value')[0].k[0],10)
  app.ack()
  app.source(source+'<Value>{p.x}</Value>')
  app.ack()
  assert.equal(value(a,[50,80]),12)
  app.input(a,'onCommit',[50,80])
  assert.deepEqual(app.find('Value').map(n=>n.k[0]),[12,5])
})

test('preview never runs an effectful handler, shadowed helper, getter or value coercion',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [x,save]=useState(5)
const [n,count]=useState(0)
globalThis.calls??=0
const side={get offset(){globalThis.calls++;return 2}}
const unsafe={valueOf(){globalThis.calls++;return 3}}
const unit=10
const convert=p=>p[0]/unit
const callback=p=>{count(n+1);save(p[0])}
const fake=v=>{globalThis.calls++;save(v)}
function Child({unit}) {
  return <Handle label="同名" value={[x,60]} onChange={p=>save(convert(p))}/>
}
@end
<Scene alt="位置" viewBox="0 0 100 100">
  <Handle label="属性" value={[x,10]} onChange={p=>save(p[0]+side.offset)}/>
  <Handle label="对象" value={[x,20]} onChange={p=>save(p[0]*unsafe)}/>
  <Handle label="多次写" value={[x,30]} onChange={callback}/>
  <Handle label="转发" value={[x,40]} onChange={p=>fake(p[0])}/>
  <Handle label="异步" value={[x,50]} onChange={async p=>{await task.delay(5);save(p[0])}}/>
  <Child unit={2}/>
</Scene>

<Value>{x+100*n+1000*globalThis.calls}</Value>`)
  app.ack()
  const handles=app.find('Dot')
  for(const dot of handles) {
    const frame=app.preview(dot,[40,20])
    assert.equal(frame.find(n=>n.tag==='Value').k[0],5,dot.drag.label)
  }
  app.input(handles[2],'onCommit',[40,20])
  assert.equal(app.find('Value')[0].k[0],140)
})

test('a scalar projection uses only the captured setter and built-in Math',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [x,save]=useState(5)
const [y,setY]=useState(5)
globalThis.calls??=0
Math.trunc=v=>{globalThis.calls++;return v}
@end
<Scene alt="位置" viewBox="0 0 100 100">
  <Handle label="量" value={x*2} min={0} max={180} from={[0,10]} to={[100,10]} onChange={v=>save(Math.trunc(v/2))}/>
  <Handle label="角" value={[x,y]} onChange={q=>save(Math.atan2(q[1],q[0])*180/Math.PI)}/>
</Scene>

<Value>{x+y+100*globalThis.calls}</Value>`)
  app.ack()
  const [h,angle]=app.find('Dot')
  assert.equal(app.preview(h,0).find(n=>n.tag==='Value').k[0],5)
  assert.equal(app.preview(h,8).find(n=>n.tag==='Value').k[0],9)
  assert.equal(app.preview(angle,[10,10]).find(n=>n.tag==='Value').k[0],50)
  app.input(h,'onCommit',8)
  assert.equal(app.find('Value')[0].k[0],109)
})

test('linked numeric controls display values between ticks but accept only their own steps',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [x,setX]=useState(1)
@end
<Scene alt="距离" viewBox="0 0 100 40">
  <Handle label="点" value={[10*x,20]} onChange={q=>setX(q[0]/10)}/>
</Scene>

<NumberField label="输入" min={0} max={10} step={0.5} value={x} onChange={setX}/>

<Slider label="试算" min={0} max={10} step={0.5} value={x} onChange={setX}/>`)
  const [dot]=app.find('Dot')
  app.ack()
  const controls=app.preview(dot,[0,20]).filter(n=>['NumberField','Slider'].includes(n.tag))
  assert.deepEqual(controls.map(n=>n.p.value),[0,0])
  app.input(dot,'onCommit',[31.25,20])
  for (const tag of ['Slider','NumberField']) {
    const [control]=app.find(tag)
    assert.equal(control.p.value,3.125)
    assert(!accepts(control,'onChange',3.125))
    assert(accepts(control,'onChange',3.5))
    const bad=structuredClone(app.last.tree)
    bad.find(n=>n.tag===tag).p.value=10.25
    assert.throws(()=>validateTree(bad),{code:'PROP'})
  }
})

test('a wider edit pauses narrower numeric controls and restores them without clamping the state',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [n,set]=useState(5)
@end
<NumberField label="时长" min={-10} max={100} value={n} onChange={set}/>

<Slider label="短时" min={0} max={10} value={n} onChange={set}/>

<NumberField label="精调" min="0" max="10" value={n} onChange={set}/>

<Value>{n*2}</Value>`)
  for(const value of [80,-5,7]){
    app.ack()
    app.input(app.find('NumberField')[0],'onChange',value)
    assert.equal(app.find('Value')[0].k[0],2*value)
    for(const control of [app.find('Slider')[0],app.find('NumberField')[1]]){
      assert.equal(control.p.value,value)
      assert.equal(accepts(control,'onChange',7),value===7)
      assert(!accepts(control,'onChange',80))
      if(value!==7)assert.deepEqual(control.events,[])
    }
  }
  const bad=structuredClone(app.last.tree)
  Object.assign(bad.filter(n=>n.tag==='NumberField')[1],{events:[],p:{label:'无效范围',disabled:true,min:2,max:1,value:5}})
  assert.throws(()=>validateTree(bad),{code:'PROP'})
})

test('permanently disabled and read-only controls need no fake handlers, edits still require one',async t=>{
  const app=await fragment(t)
  app.source(`@js
function Locked(){return <NumberField label="固定" value={8} readOnly={true}/>}
@end
<Stack>
  <Locked/>
  <Checkbox label="确认" checked disabled/>
  <Switch label="状态" value={false} disabled/>
  <Slider label="范围" value={12} disabled/>
  <RangeSlider label="区间" value={[0,8]} disabled/>
  <Select label="日期" value={1} options={[1,2]} disabled/>
  <Field label="说明" value="只读" readOnly/>
</Stack>`)
  const controls=app.find('Stack')[0].k
  assert.equal(controls.length,7)
  assert(app.last.hasField)
  for(const control of controls){
    assert.deepEqual(control.events,[])
    assert(!accepts(control,'onChange',control.p.value))
    const forged=structuredClone(control)
    forged.events.push('onChange')
    assert.throws(()=>validateTree([forged]),{code:'PROTOCOL'})
  }
  for(const body of [
    '<NumberField label="输入" value={1} readOnly={false}/>',
    '<Select label="选择" value={1} options={[1,2]} disabled={false}/>',
    '<Checkbox label="确认" disabled checked={false} onChange="none"/>',
    '<Checkbox label="确认" checked {...{disabled:false}}/>',
    '<Switch label="状态" value={false} disabled={1===1}/>',
    '<Switch label="状态" disabled/>'
  ]){
    const invalid=await fragment(t)
    invalid.source(body)
    assert.equal(invalid.fault?.code,'PROP',body)
  }
})

test('arcs round-trip clockwise and reverse across zero, with step and seam handling',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [t,set]=useState(15)
@end
<Scene alt="转动" viewBox="0 0 100 100">
  <Handle label="时间" value={t} onChange={set} min={0} max={20} step={0.01} center={[50,50]} radius={50} angles={[-90,30]}/>
</Scene>`)
  const [n]=app.find('Dot')
  const track=n.drag.track
  assert.deepEqual(n.p.at,[100,50])
  assert.equal(trackValue(track,[50,50]),15)
  assert.equal(trackValue(track,[50,-20]),0)
  assert.equal(trackValue(track,[50,90]),20)
  for(const angles of [[-90,30],[310,425],[120,-80],[270,-90],[0,360]]){
    const t={...track,angles}
    for(const v of [0,0.01,2.3,10,16.36,19.99,20])assert.equal(trackValue(t,trackPoint(t,v),v),v)
  }
  app.ack()
  app.input(n,'onCommit',0)
  assert.deepEqual(app.find('Dot')[0].p.at,[50,0])
})

test('unmapped arcs measure swept degrees while explicit scales keep their own units',async t=>{
  for(const [angles,extra,max] of [
    [[0,360],'',360], [[0,90],'',90], [[90,-180],'',270], [[-90,630],'',720], [[0,.5],'',.5],
    [[0,90],'min={0} max={100}',100], [[0,360],'max={60}',60]
  ]){
    const app=await fragment(t)
    app.source(`@js
const [a,set]=useState(${max/2})
@end
<Scene alt="弧线" viewBox="0 0 100 100">
  <Handle label="位置" value={a} onChange={set} ${extra} center={[50,50]} radius={50} angles={${JSON.stringify(angles)}}/>
</Scene>
<Value>{a}</Value>`)
    const [n]=app.find('Dot')
    assert.equal(n.drag.track.max,max)
    const mid=(angles[0]+angles[1])*Math.PI/360
    assert(Math.abs(n.p.at[0]-50-50*Math.cos(mid))<1e-7)
    assert(Math.abs(n.p.at[1]-50-50*Math.sin(mid))<1e-7)
    assert.equal(trackValue(n.drag.track,n.p.at,max/2),max/2)
    app.ack()
    app.input(n,'onCommit',max)
    assert.equal(app.find('Value')[0].k[0],max)
  }
})

test('a scalar arc can cross the seam repeatedly in either direction without losing the turn count',async t=>{
  for(const angles of [[270,2070],[270,-1530],[55,595],[0,380]]){
    const app=await fragment(t)
    app.source(`@js
const [a,set]=useState(0)
@end
<Scene alt="转动" viewBox="0 0 100 100">
  <Handle label="位置" value={a} onChange={set} min={0} max={1800} step={1} center={[50,50]} radius={50} angles={${JSON.stringify(angles)}}/>
</Scene>`)
    const [n]=app.find('Dot')
    let v=0
    const track=n.drag.track
    for(const direction of [1,-1]){
      for(let i=0;i<180;i++){
        const expected=v+direction*10
        v=trackValue(track,trackPoint(track,expected),v)
        assert.equal(v,expected)
        assert.equal(trackValue(track,[50,50],v),v)
      }
    }
    assert.equal(v,0)
    app.ack()
    app.input(n,'onCommit',1800)
    assert.equal(app.find('Dot')[0].drag.track.value,1800)
  }
})

test('coarse multi-turn steps track the unsnapped pointer until release',()=>{
  for(const angles of [[-90,1710],[90,-1710]]){
    const t={min:0,max:5,step:1,value:0,angles,center:[50,50],radius:40}
    const g={}
    let v=0
    for(let i=0;i<=200;i++){
      const raw=Math.min(i,200-i)/20
      v=trackValue(t,trackPoint(t,raw),v,g)
      if(i%20!==10)assert.equal(v,Math.round(raw))
    }
    // A cancelled gesture's phase cannot spill over to a new drag.
    for(let i=0;i<=48;i++)v=trackValue(t,trackPoint(t,i/20),v,g)
    assert.equal(v,2)
    assert.equal(trackValue(t,trackPoint(t,.1),0,{}),0)
  }
})

test('shared positions may lie between ticks, edits still require a valid step',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [a,set]=useState(3.6)
@end
<Scene alt="转动" viewBox="0 0 100 100">
  <Handle label="位置" value={a} onChange={set} min={0} max={1800} step={1} center={[50,50]} radius={40} angles={[270,2070]}/>
</Scene>`)
  const [n]=app.find('Dot')
  assert.equal(n.drag.track.value,3.6)
  assert(!accepts(n,'onCommit',3.6))
  assert(!accepts(n,'onCommit',-1))
  assert(!accepts(n,'onCommit',1801))
  assert(accepts(n,'onCommit',4))
})

test('mapped point handles can display external off-step pairs without accepting invalid edits',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [p,set]=useState([1.25,3.5])
@end
<Scene alt="坐标" viewBox="0 0 100 100">
  <Handle label="位置" value={p} onChange={set} min={[0,0]} max={[5,5]} from={[0,100]} to={[100,0]}/>
</Scene>
<Value>{p[0]+p[1]}</Value>`)
  const [point]=app.find('Dot')
  assert.deepEqual(point.p.at,[25,30])
  for(const value of [[1.25,3],[1,3.5],[1,6],[-1,3],[1],[1,2,3],1])
    assert(!accepts(point,'onCommit',value))
  app.ack()
  assert.equal(app.preview(point,[2,3]).find(n=>n.tag==='Value').k[0],5)
  app.input(point,'onCommit',[2,3])
  assert.deepEqual(app.find('Dot')[0].p.at,[40,40])
})

test('piecewise numeric projections preview both branches while unsafe predicates stay commit-only',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [n,set]=useState(5)
globalThis.calls??=0
const side={get test(){globalThis.calls++;return 1}}
const clamp=v=>v<10?10:v>30?30:v
@end
<Scene alt="分段" viewBox="0 0 100 100">
  <Handle label="限制" value={[n,10]} onChange={p=>set(clamp(p[0]))}/>
  <Handle label="条件" value={[n,20]} onChange={p=>set(side.test?p[0]:0)}/>
  <Handle label="分支" value={[n,30]} onChange={p=>set(p[0]>0?p[0]:side.test)}/>
</Scene>
<Value>{100*globalThis.calls+n}</Value>`)
  const [a,b,c]=app.find('Dot')
  app.ack()
  const read=(node,v)=>app.preview(node,[v,10]).find(n=>n.tag==='Value').k[0]
  assert.equal(read(a,5),10)
  assert.equal(read(a,20),20)
  assert.equal(read(a,40),30)
  for(const node of [b,c])for(const v of [0,20])assert.equal(read(node,v),5)
  app.input(a,'onCommit',[40,10])
  assert.equal(app.find('Value')[0].k[0],30)
})

test('an invalid handle cannot turn into an action or escape its scene',async t=>{
  for(const extra of [
    'from={[0,10]} to={[0,10]}','from={[0,0]} to={[110,10]}','from={[10,0]}',
    'from={[10,0]} to={[50,0]} step={0}', 'from={[10,0]} to={[50,0]} max={-2}',
    'center={[50,51]} radius={50} angles={[0,180]}',
    'center={[50,51]} radius={50} angles={[0,380]}',
    'center={[50,50]} radius={30} angles={[0,0]}',
    'center={[50,50]} radius={30} angles={[0,180]} from={[0,0]}'
  ]){
    const app=await fragment(t)
    app.source(`@js
const [n,set]=useState(3)
@end
<Scene alt="区域" viewBox="0 0 100 100">
  <Handle label="量" value={n} onChange={set} ${extra}/>
</Scene>`)
    assert.equal(app.fault?.code,'PROP',extra)
  }
})

const beginning = `@js
const [n,set] = useState(8)
const rows = [20,25].map(id=>({id,total:Math.ceil(240*(100+n)/100/id)}))
const at = useInspect(rows,"id",{fallback:25})
function Summary({row}){return <Value unit="包">{row.total}</Value>}
@end

<Slider label="备用" value={n} min={0} max={20} onChange={set} share="备用" />

`

test('worker compiles stable prefixes, coalesces snapshots without losing zero and preserves identity on closure',async t=>{
  const app=await fragment(t)
  app.source(beginning.slice(0,40),'open')
  assert.equal(app.frames.length,0)
  app.source(beginning,'open')
  const [slider]=app.find('Slider')
  assert.equal(slider.p.value,8)
  app.ack()
  app.source(beginning+'<Summary row={at.','open')
  assert.equal(app.frames.length,1)
  app.input(slider,'onChange',1)
  app.input(slider,'onChange',0)
  app.source(beginning+`<Summary row={at.display}/>

<Table data={rows} columns={["id",{name:"包数",value:r=>r.total}]} inspect={at}/>`)
  assert.equal(app.frames.length,2)
  app.ack()
  assert.deepEqual(app.frames.map(f=>[f.frameRev,f.sourceRev,f.throughSeq]),[[1,2,0],[2,3,1],[3,4,2]])
  assert.equal(app.find('Slider')[0].id,slider.id)
  assert.equal(app.find('Slider')[0].p.value,0)
  assert.equal(app.find('Value')[0].k[0],10)
  assert.deepEqual(app.last.invalidated,[])
  const [table]=app.find('Table')
  assert.deepEqual(table.p.data.map(r=>r.包数),[12,10])
  app.ack()
  app.input(table,'pin',20)
  assert.equal(app.find('Value')[0].k[0],12)
  assert.equal(app.find('Table')[0].p.inspect.pinned,20)
})

test('a Field label on a single control works in Markdown and custom JSX, including streamed edits',async t=>{
  const app=await fragment(t)
  const body=`@js
const [n,set]=useState(2)
function Units({label}) {
  return <Field label={label}><NumberField value={n} onChange={set}/></Field>
}
@end
<Stack>
  <Field label={"共 "+n+" 个"}>
    <Slider min={1} max={8} value={n} onChange={set}/>
  </Field>
`
  app.source(body,'open')
  const [s]=app.find('Slider')
  assert.equal(s.p.label,'共 2 个')
  assert.equal(app.last.hasField,false)
  app.ack()
  app.input(s,'onChange',6)
  app.ack()
  app.source(body+'  <Units label="数量"/>\n</Stack>')
  assert.equal(app.find('Slider')[0].p.label,'共 6 个')
  const [f]=app.find('NumberField')
  assert.equal(f.p.label,'数量')
  assert.equal(f.p.value,6)
})

test('a label wrapper around an actual text input retains its privacy boundary',async t=>{
  const app=await fragment(t)
  app.source('<Field label="备注"><Field value="" onChange={()=>{}}/></Field>')
  assert.equal(app.find('Field')[0].p.label,'备注')
  assert.equal(app.last.hasField,true)
})

test('nested streams retain local hooks, shared edits and site guards as each ancestor closes',async t=>{
  const first=`@js
const [n,set]=useState(2)
function Counter() {
  const [k,inc]=useState(0)
  return <Press onPress={()=>inc(k+1)}>{k}</Press>
}
@end
<Theme>
  <Surface>
    <Stack>
      <Counter/>
      <Slider label="张数" value={n} onChange={set} share="张数"/>
`
  const result=first+'      <Heading>花费 {n*10} 元</Heading>\n'
  const closed=result+'    </Stack>\n  </Surface>\n</Theme>\n'
  const app=await fragment(t)
  app.source(first,'open')
  const [button]=app.find('Press'), [slider]=app.find('Slider')
  app.ack()
  app.input(button,'onPress')
  app.ack()
  app.input(slider,'onChange',0)
  // Append while the last edit is still awaiting its paint ACK.
  app.source(result,'open')
  app.ack()
  assert.equal(app.find('Heading')[0].k.join(''),'花费 0 元')
  app.ack()
  const count=app.frames.length
  app.source(closed,'open')
  assert.equal(app.frames.length,count)
  app.source(closed+'\n额外说明。')
  assert.equal(app.find('Press')[0].id,button.id)
  assert.equal(app.find('Press')[0].k[0],1)
  assert.equal(app.find('Slider')[0].id,slider.id)
  assert.equal(app.find('Slider')[0].p.value,0)
  assert.deepEqual(app.last.invalidated,[])
  const rewrite=await fragment(t)
  rewrite.source(first,'open')
  rewrite.source(closed.replace('张数','改写'))
  assert.equal(rewrite.fault.code,'SOURCE')
})

test('typed keys preserve local hook slots across reordering and removal never resurrects one',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [mode,set] = useState(0)
function Count({id,children}) {
  const [n,inc] = useState(()=>0)
  return <Press onPress={()=>{inc(v=>v+1);inc(v=>v+1)}}>{children}{n}</Press>
}
@end

<Press onPress={()=>set(v=>v+1)}>next</Press>

<Row>{[[1,"1"],["1",1],[1],[1,"1"]][mode].map(id=><Count key={id} id={id}>{typeof id}</Count>)}</Row>`)
  const [next,a,b]=app.find('Press')
  assert.notEqual(a.id,b.id)
  app.ack()
  app.input(b,'onPress')
  app.ack()
  app.input(next,'onPress')
  assert.deepEqual(app.find('Press').slice(1).map(n=>[n.id,n.k]),[[b.id,['string',2]],[a.id,['number',0]]])
  app.ack()
  app.input(next,'onPress')
  app.ack()
  app.input(next,'onPress')
  assert.notEqual(app.find('Press').at(-1).id,b.id)
  app.ack()
  app.input(b,'onPress')
  assert.equal(app.messages.at(-1).rejected,true)
  assert.deepEqual(app.find('Press').at(-1).k,['string',0])
})

test('standalone disclosures and checklist items use keyed state and the normal event boundaries',async t=>{
  const app=await fragment(t)
  const source=`@js
const [step,next]=useState(0)
const ids=[[1,"1"],["1",1],[1],[1,"1"]][step]
function Item({id}) {
  return <Checkbox label={typeof id} disabled={step===1} presentation="task"/>
}
@end

<Press onPress={()=>next(step+1)}>下一步</Press>

<Stack>
<Disclosure label="清单">
  {ids.map(id=><Item key={id} id={id}/>)}
</Disclosure>

`
  app.source(source,'open')
  const click=(node,value)=>{
    app.ack()
    app.input(node,node.tag==='Press'?'onPress':'onChange',value)
  }
  const [details]=app.find('Disclosure'), [a,b]=app.find('Checkbox'), [next]=app.find('Press')
  assert.equal(details.p.open,false)
  assert.deepEqual(b.events,[])
  click(b,true)
  assert.equal(app.messages.at(-1).rejected,true)
  click(details,true)
  assert.equal(app.find('Checkbox')[1].p.value,false)
  click(b,true)
  app.ack()
  const continued=source+'<Checkbox label="追加"/>\n\n'
  app.source(continued,'open')
  assert.equal(app.find('Disclosure')[0].p.open,true)
  const added=app.find('Checkbox')[2]
  click(added,true)
  app.ack()
  app.source(continued+'</Stack>')
  assert.deepEqual(app.find('Checkbox').map(n=>[n.id,n.p.value]),[[a.id,false],[b.id,true],[added.id,true]])
  click(details,false)
  click(b,false)
  assert.equal(app.messages.at(-1).rejected,true)
  click(details,true)
  click(next)
  assert.deepEqual(app.find('Checkbox').map(n=>[n.id,n.p.value,n.events]),[[b.id,true,[]],[a.id,false,[]],[added.id,true,['onChange']]])
  click(b,false)
  assert.equal(app.messages.at(-1).rejected,true)
  click(next)
  click(next)
  const fresh=app.find('Checkbox')[1]
  assert.notEqual(fresh.id,b.id)
  assert.equal(fresh.p.value,false)
  click(b,true)
  assert.equal(app.messages.at(-1).rejected,true)
})

test('an explicit checkbox or disclosure binding still needs both sides, even through spreads',async t=>{
  for(const body of [
    '<Checkbox label="甲" checked/>',
    '<Checkbox label="甲" {...{onChange:v=>v}}/>',
    '<Disclosure label="甲" onChange={v=>v}/>',
    '<Disclosure label="甲" {...{open:false}}/>',
    '<Switch label="甲"/>'
  ]){
    const app=await fragment(t)
    app.source(body)
    assert.equal(app.fault?.code,'PROP',body)
  }
})

test('a control switching between local state and a binding retires stale inputs',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [linked,link]=useState(false)
const [value,set]=useState(false)
@end

<Switch label="联动" value={linked} onChange={link}/>
<Checkbox label="完成" {...(linked?{value,onChange:set}:{})}/>`)
  const [item]=app.find('Checkbox'),[mode]=app.find('Switch')
  app.ack()
  app.input(item,'onChange',true)
  app.ack()
  app.input(mode,'onChange',true)
  const [linked]=app.find('Checkbox')
  assert.notEqual(linked.id,item.id)
  assert.equal(linked.p.value,false)
  app.ack()
  app.input(item,'onChange',true)
  assert.equal(app.messages.at(-1).rejected,true)
  app.ack()
  app.input(mode,'onChange',false)
  assert.notEqual(app.find('Checkbox')[0].id,item.id)
  assert.equal(app.find('Checkbox')[0].p.value,false)
})

test('inspect uses typed record keys, retains another preview on leave and forgets withdrawn records',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [all,set] = useState(true)
const rows = [{id:0,v:2},{id:"0",v:9}].slice(0,all?2:1)
const at = useInspect(rows,"id",{fallback:0})
@end

<Switch label="all" value={all} onChange={set}/>

<Plot data={rows} x="id" y={["v"]} inspect={at}><DotMark where={n=>n>3}/></Plot>

<Table data={rows} columns={["id","v"]} inspect={at}/>

<Press {...at.bind(0)}>zero</Press>

<Scene viewBox="0 0 80 60" alt="两条记录">
  <circle cx="20" cy="30" r="10" {...at.bind(0)} />
  <g {...at.bind("0")}><rect x="45" y="20" width="20" height="20" fill="accent" /></g>
</Scene>

<Value>{at.display.v}</Value>`)
  const [toggle]=app.find('Switch'), [plot]=app.find('Plot'), [table]=app.find('Table'), [btn]=app.find('Press')
  assert.deepEqual(app.find('DotMark')[0].p.where,[9])
  assert.equal(btn.p.inspect.item,0)
  const act=(...args)=>{ app.ack(); app.input(...args) }
  const [circle]=app.find('Circle'), [group]=app.find('Group')
  assert(accepts(circle,'pin',0))
  assert(!accepts(circle,'pin','0'))
  assert(!accepts(circle,'onPress'))
  act(group,'seek','0')
  assert.equal(app.find('Table')[0].p.inspect.current,'0')
  act(circle,'pin',0)
  assert.equal(app.find('Plot')[0].p.inspect.pinned,0)
  act(circle,'unpin')
  act(plot,'seek',0)
  act(table,'seek','0')
  act(plot,'leave')
  assert.equal(app.find('Value')[0].k[0],9)
  act(table,'pin','0')
  act(btn,'seek',0)
  assert.equal(app.find('Value')[0].k[0],9)
  act(toggle,'onChange',false)
  act(toggle,'onChange',true)
  assert.equal(app.find('Value')[0].k[0],2)
  assert.equal(app.find('Plot')[0].p.inspect.pinned,null)
})

test('hidden or disabled controls reject edits; skipped frames retain revocations and Field exclusion',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [open,setOpen]=useState(true)
const [n,set]=useState(2)
@end

<Disclosure label="detail" open={open} onChange={setOpen}>
  <Slider label="x" value={n} onChange={set} share="x"/>
</Disclosure>

{!open && <Field label="name" value="" onChange={()=>{}}/>}`)
  const [details]=app.find('Disclosure'), [slider]=app.find('Slider')
  app.ack()
  app.input(slider,'onChange',0)
  app.input(details,'onChange',false)
  app.input(slider,'onChange',1)
  assert.equal(app.messages.at(-1).rejected,true)
  app.input(details,'onChange',true)
  app.input(slider,'onChange',2)
  assert.equal(app.messages.at(-1).rejected,true)
  app.ack()
  assert.deepEqual(app.last.invalidated,[slider.id])
  assert.equal(app.last.hasField,true)
  assert.equal(app.find('Field').length,0)
  assert.equal(app.find('Slider')[0].p.value,0)
  assert.equal(accepts({...slider,p:{...slider.p,disabled:true}},'onChange',0),false)
  app.ack()
  app.input(slider,'onChange',1)
  assert.equal(app.find('Slider')[0].p.value,1)
})

test('local components can return a grouped block, a transparent Fragment or a Row item',async t=>{
  const app=await fragment(t)
  app.source(`@js
function Many(){return [<Box key="a"/>,<Box key="b"/>]}
function Flat(){return <Fragment><Box/><Box/></Fragment>}
function Single(){return <Stack><Value>{0}</Value></Stack>}
@end

<Row><Many/><Flat/><Single layout={{grow:1}}/></Row>`)
  const [row]=app.find('Row')
  assert.deepEqual(row.k.map(n=>n.tag),['Box','Box','Box','Stack'])
  assert.equal(row.k[0].k.length,2)
  assert.equal(row.k.at(-1).p.layout.grow,1)
})

test('a disappearing hover target clears the preview before the next paint',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [show,toggle]=useState(true)
const at=useInspect([{id:1},{id:2}],"id",{fallback:1})
@end

<Switch label="show" value={show} onChange={toggle}/>

{show && <Press {...at.bind(2)}>peek</Press>}

<Value>{at.display.id}</Value>`)
  const [button]=app.find('Press')
  app.ack()
  app.input(button,'seek',2)
  assert.deepEqual(app.find('Value')[0].k,[2])
  app.ack()
  app.input(app.find('Switch')[0],'onChange',false)
  assert.deepEqual(app.find('Value')[0].k,[1])
})

test('RangeSlider defaults match Slider, including when one bound is supplied',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [pair,move]=useState([10,65])
@end
<RangeSlider value={pair} label="默认" onChange={move}/>
<RangeSlider min={-20} value={pair} label="起点" onChange={move}/>
<RangeSlider max={200} value={pair} label="终点" onChange={move}/>`)
  const [both,lower,upper]=app.find('RangeSlider')
  for(const pair of [[-1,35],[35,101],[99,42],[10.1,11]])assert.ok(!accepts(both,'onChange',pair))
  assert.ok(accepts(lower,'onChange',[-20,100]))
  assert.ok(accepts(upper,'onChange',[0,200]))
  app.ack()
  app.input(both,'onChange',[0,100])
  assert.deepEqual(app.find('RangeSlider').map(n=>n.p.value),[[0,100],[0,100],[0,100]])
})

test('only eligible options and ordered, aligned pairs cross the action boundary',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [ids,choose]=useState([1])
const [pair,move]=useState([0,10])
@end

<Select multiple label="choices" value={ids} onChange={choose}
  options={[{value:1,label:"a"},{value:"1",label:"b"},{value:2,label:"c",disabled:true}]}/>

<RangeSlider min={0} max={10} step={2} value={pair} label="interval" onChange={move}/>`)
  const [select]=app.find('Select'), [range]=app.find('RangeSlider')
  for (const ids of [[2],[0],[1,1],1]) assert.equal(accepts(select,'onChange',ids),false)
  for (const pair of [[4,0],[0,1],[0,Infinity],[-2,2],[0,2,4]]) assert.equal(accepts(range,'onChange',pair),false)
  app.ack()
  app.input(select,'onChange',[1,'1'])
  app.ack()
  app.input(range,'onChange',[0,0])
  assert.deepEqual(app.find('Select')[0].p.value,[1,'1'])
  assert.deepEqual(app.find('RangeSlider')[0].p.value,[0,0])
})

test('managed delays wake an active action, newer edits and disposal suppress old work', async t=>{
  const app=await fragment(t)
  app.source(`@js
const [n,set] = useState(1)
async function submit(){await task.delay(15);set(x=>x+1)}
@end

<Press onPress={submit}>{n}</Press>

<Press onPress={()=>set(4)}>reset</Press>`)
  const [go,reset]=app.find('Press')
  app.ack()
  app.input(go,'onPress')
  app.ack()
  await pause(35)
  assert.equal(app.find('Press')[0].k[0],2)
  app.ack()
  app.input(go,'onPress')
  app.ack()
  app.input(reset,'onPress')
  app.ack()
  await pause(35)
  assert.equal(app.find('Press')[0].k[0],4)
  app.input(go,'onPress')
  app.ack()
  const count=app.messages.length
  app.dispose()
  await pause(35)
  assert.equal(app.messages.length,count)
})

const drawing = `@js
const [p,save] = useState([80,60])
const d = useDrag(p,{label:"端点",onCommit:save})
@end

<Scene box={[-20,0,240,120]} alt="移动端点">
  <Line a={[20,60]} b={d.point}/>
  <Circle at={d.point} r={13}/>
  <Group><Dot at={d.point} r={6} {...d.bind}/></Group>
</Scene>`

test('uncommitted tails can change and a trailing CR becomes a boundary only on the next chunk',async t=>{
  const app=await fragment(t)
  app.source(beginning,'open')
  const [slider]=app.find('Slider')
  app.ack()
  app.source(beginning+'<Text wrong/>\n','open')
  app.source(beginning+'<Text wrong/>\n<Text','open')
  assert.equal(app.frames.length,1)
  const fixed=beginning+'<Stack>\n<Value>{n}</Value>\r'
  app.source(fixed,'open')
  assert.equal(app.frames.length,1)
  app.source(fixed+'</','open')
  assert.equal(app.find('Slider')[0].id,slider.id)
  assert.equal(app.find('Value')[0].k[0],8)
  app.ack()
  app.source(fixed+'</Stack>')
  assert.equal(app.find('Slider')[0].id,slider.id)
})

test('a shared point draws without a dangling link until its validated handle arrives',async t=>{
  const prefix=drawing.slice(0,drawing.indexOf('  <Group>'))
  const app=await fragment(t)
  app.source(prefix,'open')
  const [line]=app.find('Line')
  assert.deepEqual(line.p.b,[80,60])
  assert.equal(line.links,undefined)
  assert.equal(app.find('Circle')[0].links,undefined)
  app.ack()
  app.source(drawing.slice(0,drawing.indexOf('</Scene>')),'open')
  assert.equal(app.find('Line')[0].id,line.id)
  assert.deepEqual(app.find('Line')[0].links,{b:app.find('Dot')[0].drag.id})
  const missing=await fragment(t)
  missing.source(prefix+'</Scene>\n','open')
  assert.equal(missing.find('Line')[0].links,undefined)
  missing.ack()
  missing.source(prefix+'</Scene>\n')
  assert.equal(missing.fault?.code,'PROP')
})

test('one drag commit drives all linked geometry and formulas, without exposing browser events',async t=>{
  const app=await fragment(t)
  app.source(drawing+'\n\n','open')
  const [handle]=app.find('Dot')
  const {id}=handle.drag
  assert.deepEqual(handle.events,['onCommit'])
  assert.deepEqual(handle.links,{at:id})
  assert.deepEqual(app.find('Line')[0].links,{b:id})
  assert.deepEqual(app.find('Circle')[0].events,[])
  app.ack()
  app.input(handle,'onCommit',[-20,120])
  app.ack()
  app.source(drawing+'\n\n<Value>{p[0]+p[1]}</Value>')
  assert.deepEqual(app.find('Value')[0].k,[100])
  assert.equal(app.find('Dot')[0].id,handle.id)
  assert.deepEqual(app.find('Dot')[0].drag,{id,label:'端点'})
  for (const [tag,field] of [['Line','b'],['Circle','at'],['Dot','at']]) {
    assert.deepEqual(app.find(tag)[0].p[field],[-20,120])
  }
  for (const value of [[221,120],[-21,0],[0,-1],[0,121],[0,0,1],{x:1,y:2},[0,NaN]]) {
    app.ack()
    app.input(handle,'onCommit',value)
    assert.equal(app.messages.at(-1).rejected,true)
    assert.deepEqual(app.find('Dot')[0].p.at,[-20,120])
  }
})

test('a second scene may read but cannot own the same drag',async t=>{
  const app=await fragment(t)
  app.source(drawing+'\n\n<Scene box={[0,0,240,120]} alt="other"><Circle at={d.point} r={2}/></Scene>')
  const [handle]=app.find('Dot')
  assert.deepEqual(app.find('Circle')[1].events,[])
  app.ack()
  assert.deepEqual(app.preview(handle,[36,29]).filter(n=>n.tag==='Circle').map(n=>n.p.at),[[36,29],[36,29]])
  app.input(handle,'onCommit',[36,29])
  assert.deepEqual(app.find('Circle')[1].p.at,[36,29])
})

test('preview follows a nested point through a local component, with no writes, commits or borrowed callbacks',async t=>{
  const app=await fragment(t)
  app.source(`@js
const [rows,save]=useState([{p:[40,10]},{p:[40,10]}])
const [count,add]=useState(0)
function Marker({pos,change}){
  const d=useDrag(pos,{label:"A",onCommit:change})
  const [x,y]=d.point
  return <g><line x1={0} y1={0} x2={x*2} y2={y}/><circle cx={pos[0]} cy={pos[1]} r={4} {...d.bind}/></g>
}
if(rows[0].p[0]===8)rows[1].p[0]=21
@end

<Scene viewBox="0 0 100 50" alt="A">
  <Marker pos={rows[0].p} change={q=>{save([{p:q},rows[1]]);add(count+1)}}/>
</Scene>

<Value>{rows[0].p[0]+rows[1].p[0]}</Value>

<Value>{count}</Value>

<Value>{1/rows[0].p[1]}</Value>`)
  const [a]=app.find('Circle')
  const values=nodes=>nodes.filter(n=>n.tag==='Value').map(n=>n.k[0])
  assert.equal(app.preview(a,[8,20]),undefined) // unacknowledged frame
  app.ack()
  for(const p of [[8,0],[-1,5],[20,52],[NaN,0]])assert.equal(app.preview(a,p),undefined)
  const first=app.preview(a,[8,20])
  assert.deepEqual(first.find(n=>n.tag==='Line').p.b,[16,20])
  assert.deepEqual(values(first),[29,0,0.05])
  assert.deepEqual(values(app.preview(a,[30,10])),[70,0,0.1])
  assert.equal(app.frames.length,1)
  assert.deepEqual(values(app.find('Value')),[80,0,0.1])
  app.input(a,'onCommit',[16,10])
  app.ack()
  assert.deepEqual(values(app.find('Value')),[56,1,0.1])
  assert.equal(app.last.throughSeq,1)
  assert.equal(app.preview(a,[30,10],1),undefined)
})

test('identical points in separate state slots remain independently draggable',async t=>{
  const app=await fragment(t)
  app.source(`@js
const shared=[10,10]
const [a,moveA]=useState(shared)
const [b,moveB]=useState(shared)
const x=useDrag(a,{label:"A",onCommit:moveA})
const y=useDrag(b,{label:"B",onCommit:moveB})
@end

<Scene viewBox="0 0 100 50" alt="AB">
  <Circle at={a} r={5} {...x.bind}/>
  <Circle at={b} r={6} {...y.bind}/>
</Scene>

<Value>{a[0]-b[0]}</Value>`)
  const [a,b]=app.find('Circle')
  app.ack()
  for(const [handle,result] of [[a,20],[b,-20]]){
    const nodes=app.preview(handle,[30,10])
    assert.deepEqual(nodes.find(n=>n.tag==='Value').k,[result])
  }
})

test('only a literal source opts into cross-view placement, checking group and text field isolation',async t=>{
  const body=`@js
const [job,set]=useState("idle")
@end

<Box label="A" dropGroup="jobs" drag="alpha">A</Box>

<Box label="B" dropGroup="jobs" drag={job}>B</Box>

<Box label="C" dropGroup="time" drag="clock">C</Box>

<Surface label="D" dropGroup="jobs" onDrop={set}>{job}</Surface>`
  for(const field of [false,true]){
    const app=await fragment(t)
    app.source(body+(field?'\n\n<Field label="note" value={job} onChange={set}/>':''))
    const [a,b,c]=app.find('Box')
    assert.equal(a.transferKey,'alpha')
    assert.equal(b.transferKey,undefined)
    const [target]=app.find('Surface')
    for(const [value,place] of [[c.id,null],[null,{group:'time',key:'alpha'}],[null,{group:'jobs',key:'run'}]]){
      app.ack()
      app.input(target,'onDrop',value,place)
      assert.equal(app.messages.at(-1).rejected,field||place?.group!=='jobs')
    }
    assert.deepEqual(app.find('Surface')[0].k,[field?'idle':'run'])
  }
})

test('drag bindings fail closed across transforms and duplicate or missing handles',async t=>{
  for (const body of [
    drawing.replace('<Group>','<Group transform={[1,0,0,1,0,0]}>'),
    drawing.replace(' {...d.bind}',''),
    drawing.replace('r={13}','r={13} {...d.bind}'),
    drawing.replace('[80,60]','[300,60]'),
    drawing+'\n\n<Scene box={[0,0,240,120]} alt="other"><Circle at={d.point} r={2} {...d.bind}/></Scene>'
  ]) {
    const app=await fragment(t)
    app.source(body)
    assert.equal(app.fault?.code,'PROP')
    assert.equal(app.frames.length,0)
  }
})

test('a drag can preview its own moving track without committing a new input space',async t=>{
  const source=`@js
const [x,move]=useState(0)
const y=80-x*x/200
@end

<Scene alt="移动" viewBox="0 0 120 100">
  <Handle label="位置" value={x} onChange={move} min={0} max={100} from={[10,y]} to={[110,y]}/>
</Scene>

<Value>{y}</Value>`
  const app=await fragment(t)
  app.source(source)
  const [old]=app.find('Dot')
  app.ack()
  const draft=app.preview(old,40)
  assert.deepEqual(draft.find(n=>n.drag).p.at,[50,72])
  assert.equal(draft.find(n=>n.tag==='Value').k[0],72)
  assert.equal(app.find('Value')[0].k[0],80)
  app.input(old,'onCommit',40)
  assert.deepEqual(app.find('Dot')[0].p.at,[50,72])
  assert.notEqual(app.find('Dot')[0].id,old.id)
  app.ack()
  app.input(old,'onCommit',60)
  assert.equal(app.messages.at(-1).rejected,true)
  assert.equal(app.find('Value')[0].k[0],72)
  const rescaled=await fragment(t)
  rescaled.source(source.replace('max={100}','max={100+x}'))
  rescaled.ack()
  assert.equal(rescaled.preview(rescaled.find('Dot')[0],40),undefined)
})

test('a changed scene invalidates its old handles even if coordinates are still in range',async t=>{
  const app=await fragment(t)
  app.source(drawing.replace('@js','@js\nconst [size,resize]=useState(240)')
    .replace('240,120','size,120')+'\n\n<Press onPress={()=>resize(270)}>widen</Press>')
  const [old]=app.find('Dot')
  assert.equal(accepts({...old},'onCommit',[90,60]),false)
  app.ack()
  app.input(app.find('Press')[0],'onPress')
  assert.notEqual(app.find('Dot')[0].id,old.id)
  app.ack()
  app.input(old,'onCommit',[90,60])
  assert.equal(app.messages.at(-1).rejected,true)
  assert.deepEqual(app.find('Dot')[0].p.at,[80,60])
})

test('normal lexical names can shadow helpers in JavaScript and local components',async t=>{
  const app=await fragment(t)
  app.source(`@js
const data = [{task:"A",asset:3},{task:"B",asset:4}]
function Item({task,asset}){return <Text>{task+asset}</Text>}
@end

<Stack>{data.map(task=><Item key={task.task} task={task.task} asset={task.asset}/>)}</Stack>`)
  assert.deepEqual(app.find('Text').map(n=>n.k[0]),['A3','B4'])
})

test('QuickJS has no ambient browser APIs; one interrupted fragment does not affect another',async t=>{
  const ok=await fragment(t), loop=await fragment(t)
  ok.source(`@js
const values = [0,null,4]
@end

<Text>{[typeof fetch,typeof postMessage,typeof document,typeof WebSocket,typeof indexedDB].join(",")}</Text>

<Value>{data.mean(values)}</Value>

<Text>{data.extent(values).join("-")}</Text>`)
  loop.source('<Press onPress={()=>{while(true){}}}>loop</Press>')
  const [button]=loop.find('Press')
  loop.ack()
  loop.input(button,'onPress')
  assert.equal(loop.fault?.code,'BUDGET')
  assert.deepEqual(ok.find('Text').map(n=>n.k[0]),[Array(5).fill('undefined').join(','),'0-4'])
  assert.equal(ok.find('Value')[0].k[0],2)
})

test('invalid output, unsafe sharing, source edits and malformed resources fail closed',async t=>{
  for (const [body,code] of [
    ['<Table data={[{get x(){return 1}}]} columns={["x"]}/>','DATA'],
    ['<Table data={[{x:NaN}]} columns={["x"]}/>','DATA'],
    ['<Image alt="test" asset={asset.inline("image/png","YWJj")}/>','ASSET'],
    ['<Row>{[1,1].map(k=><Text key={k}>{k}</Text>)}</Row>','KEY'],
    ['<Row>{Array.from({length:2100},(_,i)=><Text key={i}>{i}</Text>)}</Row>','BUDGET'],
    ['<Row>{[1,2].map(k=><Switch key={k} label="x" value onChange={()=>{}} share="x"/>)}</Row>','SHARE'],
    ['@js\nthrow Error("secret")\n@end\n\n<Text>hello</Text>','EXEC']
  ]) {
    const app=await fragment(t)
    app.source(body)
    assert.equal(app.fault?.code,code,body)
    assert.doesNotMatch(JSON.stringify(app.messages),/secret/)
    assert.equal(app.frames.length,0)
  }
  const app=await fragment(t)
  app.source(beginning,'open')
  app.ack()
  app.source(beginning.replace('备用','changed'))
  assert.equal(app.fault?.code,'SOURCE')
})
