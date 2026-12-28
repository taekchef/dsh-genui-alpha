import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRuntime} from '../src/live/runtime.js'
import {verifyTree} from '../src/live/runtime-check.js'
import {validateTree} from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function run(t,body) {
  let frame,fault,seq=0
  const app=await createRuntime(wasm,m=>{
    if(m.type==='frame')frame=m.frame
    if(m.type==='fault')fault=m.code
  })
  t.after(app.dispose)
  app.receive({type:'source',body,phase:'closed',sourceRev:1})
  return {
    get fault(){return fault},
    nodes(tag) {
      assert.equal(fault,undefined)
      return [...validateTree(frame.tree).values()].filter(n=>n.tag===tag)
    },
    act(node,kind,value) {
      app.receive({type:'ack',frameRev:frame.frameRev})
      app.receive({type:'event',event:{target:node.id,kind,value,seq:++seq}})
    }
  }
}

test('local JSX wrappers forward children and events, with explicit children taking precedence',async t=>{
  const app=await run(t,`@js
const [n,set]=useState(0)
function Button(props){return <Press {...props}/>}
function Relay(props){return <Button {...props}/>}
function Source(props){return <Box {...props}>{props.children}</Box>}
function Target(props){return <Surface {...props}><Value>{n}</Value></Surface>}
@end

<Relay onPress={()=>set(n+1)}>增加</Relay>

<Source drag={7} label="甲">甲</Source>

<Target label="乙" onDrop={set}>替换我</Target>`)
  const [press]=app.nodes('Press'), [src]=app.nodes('Box'), [dst]=app.nodes('Surface')
  assert.deepEqual(press.k,['增加'])
  assert.deepEqual(src.k,['甲'])
  assert.deepEqual(dst.k.map(n=>n.tag),['Value'])
  for(const n of [press,src,dst])assert(!Object.hasOwn(n.p,'children'))
  app.act(press,'onPress')
  assert.deepEqual(app.nodes('Value')[0].k,[1])
  app.act(dst,'onDrop',src.id)
  assert.deepEqual(app.nodes('Value')[0].k,[7])
})

test('a forwarded drag survives passing through zero-sized SVG geometry and back',async t=>{
  const app=await run(t,`@js
const [p,set]=useState([3,4])
const d=useDrag(p,{label:"点",onCommit:set})
function Mark(props){return <g {...props}><circle r="4"/></g>}
@end

<Scene viewBox="0 0 70 50" alt="尺寸">
  <rect width={p[0]} height={p[1]}/>
  <circle r={Math.hypot(...p)}/>
  <circle r="0"/>
  <Mark {...d.bind}/>
</Scene>`)
  const [mark]=app.nodes('Group')
  for(const [x,y] of [[0,4],[0,0],[3,0],[3,4]]) {
    app.act(mark,'onCommit',[x,y])
    assert.deepEqual(app.nodes('Rect')[0].p.size,[x,y])
    assert.deepEqual(app.nodes('Circle').map(n=>n.p.r),[Math.hypot(x,y),0,4])
    assert.equal(app.nodes('Group')[0].id,mark.id)
  }
})

test('forwarding does not bypass child restrictions or geometry bounds',async t=>{
  const app=await run(t,`@js
function Shape(props){return <circle r={2} {...props}/>}
@end

<Scene viewBox="0 0 40 40" alt="图"><Shape>非法子项</Shape></Scene>`)
  assert.equal(app.fault,'CHILD')
  const scene=(tag,p)=>[{id:'n1',tag:'Scene',p:{box:[0,0,40,40],alt:'图'},events:[],
    k:[{id:'n2',tag,p:{at:[1,2],...p},events:[],k:[]}]}]
  for(const inspect of [verifyTree,validateTree]) {
    inspect(scene('Circle',{r:0}))
    inspect(scene('Rect',{size:[3,0]}))
    for(const r of [-1,1e7,Infinity])assert.throws(()=>inspect(scene('Circle',{r})))
    for(const size of [[-1,2],[1,-1],[0],[1,1e7]])assert.throws(()=>inspect(scene('Rect',{size})))
    assert.throws(()=>inspect(scene('Dot',{r:0})))
  }
})
