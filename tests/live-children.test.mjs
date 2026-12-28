import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compile } from '../src/live/compiler.js'
import { createRuntime } from '../src/live/runtime.js'
import { validateTree } from '../src/live/validate.js'

const wasm = await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function render(t, body) {
  let frame, fault
  const app = await createRuntime(wasm, m => {
    if (m.type==='frame') frame=m.frame
    if (m.type==='fault') fault=m.code
  })
  t.after(app.dispose)
  app.receive({type:'source',body,phase:'closed',sourceRev:1})
  return {
    get fault() { return fault },
    nodes(tag) {
      assert.equal(fault,undefined)
      return [...validateTree(frame.tree).values()].filter(n=>n.tag===tag)
    },
    press(id) {
      app.receive({type:'ack',frameRev:frame.frameRev})
      app.receive({type:'event',event:{target:id,kind:'onPress',seq:1}})
    }
  }
}

test('custom props distinguish absent, explicit empty, one and many children through a relay',async t=>{
  const app=await render(t,`@js
function Describe(props) {
  const c=props.children
  const kind=!Object.hasOwn(props,'children') ? 'absent' :
    Array.isArray(c) ? 'array '+c.length : typeof c+' '+String(c)
  return <Text>{kind}</Text>
}
function Relay(p) { return <Describe {...p}/> }
@end
<Stack>
  <Relay/>
  <Relay children={undefined}/>
  <Relay children={null}/>
  <Relay children=""/>
  <Relay>{false}</Relay>
  <Relay>{0}</Relay>
  <Relay>甲</Relay>
  <Relay children={[]}/>
  <Relay>{[1]}</Relay>
  <Relay children={[1]}/>
  <Relay>{1}{2}</Relay>
</Stack>`)
  assert.deepEqual(app.nodes('Text').map(n=>n.k[0]),[
    'absent','undefined undefined','object null','string ','boolean false',
    'number 0','string 甲','array 0','array 1','array 1','array 2'
  ])
})

test('nested, named and spread children carry the same value and retain live callbacks',async t=>{
  const app=await render(t,`@js
const [n,set]=useState(0)
function Amount({children=7}) { return <Value>{children}</Value> }
function Wrap(p) { return <Stack {...p}/> }
function Step({children}) { return <Press children={children} onPress={()=>set(n+1)}/> }
@end
<Wrap>
  <Amount/>
  <Amount>{n}</Amount>
  <Amount children={n}/>
  <Amount {...{children:n}}/>
  <Value children={n}/>
  <Step children={<Text>再加一</Text>}/>
</Wrap>`)
  const amounts=()=>app.nodes('Value').map(node=>node.k[0])
  assert.deepEqual(amounts(),[7,0,0,0,0])
  const button=app.nodes('Press')[0]
  assert.deepEqual(button.k[0].k,['再加一'])
  assert(!Object.hasOwn(button.p,'children'))
  app.press(button.id)
  assert.deepEqual(amounts(),[7,1,1,1,1])
  assert.equal(app.nodes('Press')[0].id,button.id)
})

test('named children have the same static placement and collision checks as nested content',()=>{
  for (const source of [
    '<Value children={0} value={2}/>',
    '<Text children="甲">乙</Text>',
    '@js\nconst Local = p=><Text {...p}/>\n@end\n<Local children={null}>乙</Local>',
    '<Meter value={1} max={2} children="甲"/>',
    '<Press children={<Stack children={<Press>乙</Press>}/>}/>',
    '<Text children={<Box/>}/>'
  ]) assert.throws(()=>compile(source),{code:'CHILD'},source)
  assert.throws(()=>compile('<Text children="甲" children="乙"/>'),{code:'PROP'})
})

test('spread forwarding does not admit duplicate props, accessors or illegal children',async t=>{
  for (const [source,code] of [
    ['<Text children="甲" {...{children:"乙"}}/>','PROP'],
    ['<Text {...{get children(){throw Error()}}}/>','PROP'],
    ['<Value value={2} {...{children:0}}/>','CHILD'],
    ['<Meter value={1} max={2} {...{children:"乙"}}/>','CHILD'],
    ['<Press {...{children:<Press>乙</Press>}}/>','CHILD'],
    ['<Text children={{tag:"Text",p:{},k:[]}}/>','CHILD']
  ]) assert.equal((await render(t,source)).fault,code,source)
})
