import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compile } from '../src/live/compiler.js'
import { createRuntime } from '../src/live/runtime.js'
import { verifyTree, validateTree } from '../src/live/runtime-check.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function render(body) {
  const messages=[]
  const app=await createRuntime(wasm,m=>messages.push(m))
  try {
    app.receive({type:'source',body,phase:'closed',sourceRev:1})
    return messages.find(m=>m.type==='fault'||m.type==='frame')
  } finally { app.dispose() }
}

test('muted becomes a text tone only on built-ins after JSX and MDX forwarding',async()=>{
  const result=await render(`@js
function Reading(p){return <Value {...p}/>}
function Caption({muted}){return <Text muted={muted}>标签</Text>}
@end
<Grid min={220} columns={2} gap="md">
  <Stack><Text muted>上限</Text><Meter value={1.2} max={1.5}/></Stack>
  <Stack><Reading value={3} muted/><Caption muted={false}/></Stack>
</Grid>`)
  assert.equal(result.type,'frame')
  const nodes=[...validateTree(result.frame.tree).values()]
  assert.deepEqual(nodes.filter(n=>n.tag==='Text').map(n=>n.p),[{tone:'muted'},{}])
  assert.deepEqual(nodes.find(n=>n.tag==='Value').p,{tone:'muted'})
  assert.deepEqual(nodes.find(n=>n.tag==='Meter').p,{value:1.2,max:1.5})
})

test('muted requires a single boolean tone source and never enters the wire schema',async()=>{
  for(const body of ['<Text muted tone="body"/>','<Value color="accent" muted>{1}</Value>',
    '<Text muted muted/>','<Surface muted/>','<Scene alt="图"><text muted>字</text></Scene>'])
    assert.throws(()=>compile(body),{code:'PROP'},body)
  for(const body of ['<Text muted="false"/>','<Text muted={undefined}/>','<Value muted={1}>{2}</Value>',
    '<Text {...{tone:"body"}} muted/>','<Value color="body" {...{muted:false}}>{2}</Value>'])
    assert.equal((await render(body)).code,'PROP',body)
  for(const validate of [verifyTree,validateTree])
    assert.throws(()=>validate([{id:'n1',tag:'Text',p:{muted:true},events:[],k:['字']}]),{code:'PROP'})
})
