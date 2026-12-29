import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compile } from '../src/live/compiler.js'
import { createRuntime } from '../src/live/runtime.js'
import { validateTree } from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function render(body) {
  let frame,fault
  const app=await createRuntime(wasm,m=>{
    if (m.type==='frame') frame=m.frame
    if (m.type==='fault') fault=m.code
  })
  try {
    app.receive({type:'source',sourceRev:1,phase:'closed',body})
    return fault ?? [...validateTree(frame.tree).values()]
  } finally {
    app.dispose()
  }
}

test('Value reads a single decimal text child in JSX and MDX, including multiline MDX',async()=>{
  const nodes=await render(`@js
function Summary(){return <Stack><Value>8</Value><Value unit="元"> -2.50 </Value><Text>8</Text></Stack>}
@end
<Summary/>
<Value>8</Value>
<Value unit="元">
  -2.50
</Value>
<Value>0</Value>
<Value>+0.25</Value>
<Value>0.000000123</Value>
<Value>9007199254740991</Value>`)
  assert.ok(Array.isArray(nodes),String(nodes))
  assert.deepEqual(nodes.filter(n=>n.tag==='Value').map(n=>[n.p,n.k]),[
    [{},[8]],[{unit:'元'},[-2.5]],[{},[8]],[{unit:'元'},[-2.5]],
    [{},[0]],[{},[0.25]],[{},[1.23e-7]],[{},[Number.MAX_SAFE_INTEGER]]
  ])
  assert.deepEqual(nodes.find(n=>n.tag==='Text').k,['8'])
})

test('Value preserves a single textual reading without coercing or formatting it',async()=>{
  for (const source of [
    '<Value value="8"/>','<Value children="8"/>','<Value>{"8"}</Value>',
    '@js\nconst n="8"\n@end\n<Value>{n}</Value>',
    '@js\nfunction V(){return <Value>{"8"}</Value>}\n@end\n<V/>',
    '@js\nfunction V({children}){return <Value>{children}</Value>}\n@end\n<V>8</V>'
  ]){
    const nodes=await render(source)
    assert.deepEqual(nodes.find(n=>n.tag==='Value').k,['8'],source)
  }
  const nodes=await render('<Row><Value label="状态" value="待开始"/><Value label="方向">向左</Value></Row>')
  assert.deepEqual(nodes.filter(n=>n.tag==='Value').map(n=>n.k),[['待开始'],['向左']])
})

test('Value rejects numeric formatting of text, mixed children and conflicting sources',async()=>{
  assert.throws(()=>compile('<Value value={8}>8</Value>'),{code:'CHILD'})
  for (const source of [
    '<Value value="8" digits={1}/>','<Value digits={2}>等待</Value>',
    '<Value>8{0}</Value>','<Value {...{value:8}}>8</Value>',
    '<Value>{false}</Value>','<Value>{["8"]}</Value>'
  ]) assert.equal(await render(source),'CHILD',source)
})

test('Value does not round unsafe decimal text or infer units and other notations',async()=>{
  for (const text of [
    '9007199254740992','-9007199254740993','9007199254740991.1','0.10000000000000001',
    '8 元','8%','008','1,000','1e3','0x10','Infinity','NaN'
  ]){
    const nodes=await render('<Value>'+text+'</Value>')
    assert.deepEqual(nodes.find(n=>n.tag==='Value').k,[text],text)
  }
})
