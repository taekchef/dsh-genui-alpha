import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {checkpoints} from '../src/shared/live.js'
import {compile} from '../src/live/compiler.js'
import {createRuntime} from '../src/live/runtime.js'
import {validateTree} from '../src/live/validate.js'

test('a complete JSX expression can publish a conditional or mapped control before the next block',()=>{
  const control='<Checkbox key={x} label={x} value={true} onChange={()=>{}}/>'
  for (const expression of [
    '{true && <Switch label="开关" value={false} onChange={()=>{}}/>}',
    '{false ? null : <><Text>内容</Text></>}',
    '{["甲","乙"].map(x=>(\n  '+control+'\n))}',
    '{["甲","乙"].map(x=>{\n  return '+control+'\n})}'
  ]) for (const eol of ['\n','\r\n','\r']) {
    const first=(expression+'\n').replaceAll('\n',eol)
    for (let i=1;i<first.length;i++) assert.equal(compile(first.slice(0,i),'open'),null)
    const next=first+'<Stack>'
    assert.equal(checkpoints(next)[0],first.length)
    const ready=compile(next,'open')
    assert.equal(ready.length,first.length)
    assert.deepEqual(ready.sites,compile(next+'</Stack>').sites.slice(0,ready.sites.length))
    assert.equal(compile(next,'open',ready.length),null)
  }
})

test('sealed dynamic prose can appear in a growing layout, including inline Value',()=>{
  for (const opener of ['', 'Stack','Surface','Box','Theme','Fragment']) {
    for (const text of ['合计 **{3*2} 元**。','合计 <Value unit="元">{3*2}</Value>。','合计 <Value value={3*2}/> 元。']) {
      const start=opener ? '<'+opener+'>\n' : ''
      const line=start+text+'\n'
      assert.equal(compile(line,'open'),null)
      const first=line+'\n'
      const ready=compile(first+'<Text>未完','open')
      assert.equal(ready.length,first.length)
      const final=compile(first+'<Text>下一段</Text>'+(opener ? '\n</'+opener+'>' : ''))
      assert.deepEqual(ready.sites,final.sites.slice(0,ready.sites.length))
    }
  }
})

test('incomplete branches, unstable containers, scalars and incidental braces still wait',()=>{
  const branch='{true && <Text>说明</Text>}'
  for (const source of [
    '{3}', '{1 < 2}', '{"<Text/>"}', '{/* <Text/> */}', '{()=> <Text/>}',
    '{[1].map(x=>(\n  <Text>{x}</Text>\n)', '~~~jsx\n'+branch,
    '金额 <Text size={"caption"}>元</Text>。', '金额 `{3}`。',
    '金额 **{3}**\n---', '<Row>\n'+branch, '<Grid columns={2}>\n'+branch,
    '<Split>\n'+branch, '<Row>\n金额 {3} 元。', '<Grid>\n金额 {3} 元。',
    '<Scene alt="图" viewBox="0 0 10 10">\n金额 {3} 元。'
  ]) assert.equal(compile(source+'\n\n','open'),null,source)
})

test('a selection made in a mapped component updates later prose and survives the closed layout',async t=>{
  const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
  const messages=[]
  const runtime=await createRuntime(wasm,m=>messages.push(m))
  t.after(runtime.dispose)
  function paint(message) {
    messages.length=0
    runtime.receive(message)
    const frame=messages.find(m=>m.type==='frame')?.frame
    assert.ok(frame,JSON.stringify(messages))
    runtime.receive({type:'ack',frameRev:frame.frameRev})
    return [...validateTree(frame.tree).values()]
  }
  const first=`@js
const [done,set]=useState({})
function ItemRow({name}){
  const [n,save]=useState(2)
  return <Stack>
    <Checkbox label={name} value={!!done[name]} onChange={v=>set({...done,[name]:v})}/>
    <Slider label={name} value={n} min={0} max={8} onChange={save}/>
  </Stack>
}
@end
<Stack>
  {["甲","乙"].map(name=>(
    <ItemRow key={name} name={name}/>
  ))}
`
  const start=paint({type:'source',sourceRev:1,phase:'open',body:first})
  const ids=start.filter(n=>n.tag==='Slider').map(n=>n.id)
  const target=start.find(n=>n.tag==='Checkbox').id
  paint({type:'event',event:{seq:1,target,kind:'onChange',value:true}})
  paint({type:'event',event:{seq:2,target:ids[0],kind:'onChange',value:7}})
  const next=first+'\n已完成 <Value>{Object.values(done).filter(Boolean).length}</Value> 件。\n\n'
  for (const nodes of [
    paint({type:'source',sourceRev:2,phase:'open',body:next}),
    paint({type:'source',sourceRev:3,phase:'closed',body:next+'</Stack>'})
  ]) {
    const sliders=nodes.filter(n=>n.tag==='Slider')
    assert.deepEqual(sliders.map(n=>n.id),ids)
    assert.deepEqual(sliders.map(n=>n.p.value),[7,2])
    assert.equal(nodes.find(n=>n.id===target).p.value,true)
    assert.deepEqual(nodes.find(n=>n.tag==='Value').k,[1])
  }
})
