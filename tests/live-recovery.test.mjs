import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRuntime } from '../src/live/runtime.js'
import { verifyTree } from '../src/live/runtime-check.js'
import { validateTree } from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
async function start(t) {
  const messages=[]
  const app=await createRuntime(wasm,m=>messages.push(m))
  t.after(app.dispose)
  let sourceRev=0,seq=0
  const frame=()=>messages.findLast(m=>m.type==='frame')?.frame
  return {
    messages,frame,
    ack:()=>app.receive({type:'ack',frameRev:frame().frameRev}),
    source:(body,phase='open')=>app.receive({type:'source',body,phase,sourceRev:++sourceRev}),
    press:target=>app.receive({type:'event',event:{target,kind:'onPress',seq:++seq}}),
    node:tag=>[...validateTree(frame().tree).values()].find(n=>n.tag===tag),
    warning:()=>messages.at(-1).partial,
    fault:()=>messages.find(m=>m.type==='fault')
  }
}
const head=`@js
function Counter(){
  const [n,set]=useState(0)
  return <Press onPress={()=>set(n+1)}>{n}</Press>
}
@end
<Counter/>

`

test('an invalid appended program cannot replace existing hook slots, callbacks or pending edits',async t=>{
  const app=await start(t)
  app.source(head)
  const id=app.node('Press').id
  app.ack()
  app.press(id)
  for(const [body,code] of [
    ['<Value value="5" digits={2}/>','CHILD'],
    ['<Text size={-1}>bad</Text>','PROP'],
    ['<Split><Text>only one</Text></Split>','CHILD'],
    ['<LineChart series={[{name:"x",values:[3]},{name:"x",values:[4]}]}/>','SERIES'],
    ['<Text>{missingVariable}</Text>','EXEC']
  ]) {
    app.source(head+body+'\n\n')
    assert(!app.fault())
    assert.equal(app.warning()?.code,code)
    assert.equal(app.frame().frameRev,2)
    assert.equal(app.node('Press').id,id)
  }
  app.press(id)
  app.ack()
  assert.equal(app.node('Press').k[0],2)
  assert.equal(app.frame().throughSeq,2)
  app.ack()
  app.source(head+'<Text>已补齐</Text>','closed')
  assert(!app.fault())
  assert(!app.warning())
  assert.equal(app.node('Text').k[0],'已补齐')
  assert.equal(app.node('Press').k[0],2)
  assert.equal(app.node('Press').id,id)
  app.ack()
  app.press(id)
  assert.equal(app.node('Press').k[0],3)
})

test('when the final append fails, local edits still work but a source rewrite remains fatal',async t=>{
  const a=await start(t)
  a.source(head)
  const id=a.node('Press').id
  a.ack()
  a.source(head+'<Text>{(()=>{throw Error("PRIVATE")})()}</Text>','closed')
  assert.equal(a.warning().code,'EXEC')
  assert(!JSON.stringify(a.messages).includes('PRIVATE'))
  a.press(id)
  assert.equal(a.node('Press').k[0],1)
  a.ack()
  a.source(head.replace('n+1','n+2'),'closed')
  assert.equal(a.fault().code,'SOURCE')

  const b=await start(t)
  b.source(head)
  b.source(head+'<Row>{Array.from({length:2100},(_,i)=><Text key={i}>项</Text>)}</Row>','closed')
  assert.equal(b.fault().code,'BUDGET')
})

test('the worker and host enforce one normalized contract before committing a tree',()=>{
  const n=(tag,p={},k=[],id='n1',events=[])=>({id,tag,p,k,events})
  const cases=[
    n('Text',{weight:'heavy'}),
    n('Value',{digits:22},[1]),
    n('Slider',{value:1,label:'量'}),
    n('Theme',{accent:'unknown'}),
    n('Stack',{layout:{grow:1}}),
    n('Text',{},[n('Box',{},[],'n2')]),
    n('Viewport',{},[n('Theme',{},[],'n2')]),
    n('Scene',{box:[0,0,50,50],alt:'几何'},[n('Path',{d:'M3 4L5'},[],'n2')]),
    n('Select',{value:'a',label:'选项',presentation:'tabs',options:[{label:'项',value:'a'}]},[],'n1',['onChange']),
    n('Plot',{series:[{name:'x',values:[1]},{name:'x',values:[2]}]}),
    n('Table',{columns:['x'],data:[{z:1}]}),
  ]
  for (const item of cases) {
    const errors=[verifyTree,validateTree].map(fn=>{
      try {fn([structuredClone(item)])}catch(err){return err.code}
    })
    assert(errors[0] && errors[0]===errors[1],item.tag+': '+errors)
  }
})

test('a failed tail cannot mutate previously edited plain objects or arrays',async t=>{
  const app=await start(t)
  const prefix=`@js
const [items,set]=useState([{n:0}])
@end
<Press onPress={()=>set([{n:items[0].n+1}])}>{items[0].n}</Press>

`
  app.source(prefix)
  const id=app.node('Press').id
  app.ack()
  app.press(id)
  app.ack()
  app.source(prefix+'<Text>{(items[0].n=41,unknownName)}</Text>\n\n')
  assert.equal(app.warning().code,'EXEC')
  app.press(id)
  assert.equal(app.node('Press').k[0],2)
  app.ack()
  app.source(prefix)
  assert.equal(app.warning(),undefined)
  app.source(prefix+'<Value>{items[0].n}</Value>','closed')
  assert.equal(app.node('Value').k[0],2)
})
