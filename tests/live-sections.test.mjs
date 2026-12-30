import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {compile} from '../src/live/compiler.js'
import {createRuntime} from '../src/live/runtime.js'
import {validateTree} from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
const start='@js\nconst [n,setN]=useState(4)\n@end\n<NumberField label="数量" value={n} onChange={setN}/>\n\n'
const discount='@js\nconst [half,setHalf]=useState(false)\nconst sum=n*(half?5:10)\n@end\n<Switch label="半价" value={half} onChange={setHalf}/>\n\n'
const detail='@js\nfunction Total(){return <Value unit="元">{sum}</Value>}\n@end\n<Total/>\n'

async function render(t){
  const messages=[]
  const app=await createRuntime(wasm,m=>messages.push(m))
  t.after(app.dispose)
  let sourceRev=0,seq=0,tree=[]
  function send(message){
    messages.length=0
    app.receive(message)
    assert(!messages.find(m=>m.type==='fault'),JSON.stringify(messages))
    const frame=messages.find(m=>m.type==='frame')?.frame
    if (frame) {
      tree=[...validateTree(frame.tree).values()]
      app.receive({type:'ack',frameRev:frame.frameRev})
    }
    return messages.find(m=>m.partial)?.partial
  }
  return {
    node:tag=>tree.find(n=>n.tag===tag),
    source:(body,phase='open')=>send({type:'source',phase,body,sourceRev:++sourceRev}),
    edit:(id,value)=>send({type:'event',event:{target:id,kind:'onChange',seq:++seq,value}})
  }
}

test('a second state and computed JSX can arrive after an edit, without restarting either control',async t=>{
  const r=await render(t)
  r.source(start)
  const a=r.node('NumberField').id
  r.edit(a,7)
  r.source(start+discount.slice(0,discount.indexOf('@end')))
  assert.equal(r.node('NumberField').p.value,7)
  assert(!r.node('Switch'))
  r.source(start+discount)
  const b=r.node('Switch').id
  r.edit(b,true)
  const full=start+discount+detail
  for (const phase of ['open','closed']) {
    r.source(full,phase)
    assert.equal(r.node('Value').k[0],35)
    assert.equal(r.node('Switch').id,b)
    assert.equal(r.node('NumberField').id,a)
  }
  r.edit(a,3)
  assert.equal(r.node('Value').k[0],15)
  r.edit(b,false)
  assert.equal(r.node('Value').k[0],30)
})

test('partial later declarations stay invisible at every split; hook and attachment sites use source positions',()=>{
  const logic='@js\t\nconst note=\x60📎\n@end\nline\x60\n/*\n@end\n*/\nconst [ok,set]=useState(false)\n@end\t\n'
  const last='<Switch label={note} value={ok} onChange={set} share="同意"/>\n'
  for(const eol of ['\n','\r\n','\r']){
    const prefix=start.replaceAll('\n',eol), rest=(logic+last).replaceAll('\n',eol)
    for(let i=1;i<rest.length;i++){
      assert.equal(compile(prefix+rest.slice(0,i),'open',prefix.length),null)
    }
    const full=compile(prefix+rest)
    assert.equal(full.shares[0].start,start.length+logic.length)
    assert.equal(full.sites.at(-1).end,start.length+logic.length+last.trim().length)
    const early=compile(prefix+rest+'\n','open')
    assert.deepEqual(early.sites,full.sites)
    assert.equal(early.code,full.code)
  }
})

test('a rejected new hook cannot leak from a speculative section into the next edit',async t=>{
  const r=await render(t)
  r.source(start)
  const id=r.node('NumberField').id
  const bad=start+'@js\nconst [other,update]=useState(8)\n@end\n<Value>{unknown}</Value>\n\n'
  assert.equal(r.source(bad)?.code,'EXEC')
  r.edit(id,6)
  assert.equal(r.node('NumberField').p.value,6)
  r.source(start+discount+detail,'closed')
  assert.equal(r.node('Value').k[0],60)
})

test('markers in examples, template strings and attributes cannot become a second program',async t=>{
  const r=await render(t)
  const sample='@js\nthrow Error()\n@end'
  const body=start+['~~~js\n'+sample+'\n~~~','示例 \x60行\n'+sample+'\n后\x60',
    '<Text>{\x60行\n'+sample+'\n后\x60}</Text>','<Checkbox label="行\n'+sample+'\n后"/>'].join('\n\n')
  r.source(body,'closed')
  assert.equal(r.node('CodeBlock').k[0],sample)
  assert(r.node('Checkbox').p.label.includes('throw Error()'))
  assert.throws(()=>compile(start+'@js\nconst x=\n@end\n<Text/>'),{code:'SYNTAX',line:8})
  assert.throws(()=>compile(start+'@js\nconst x=1\n<Text/>'),{code:'SYNTAX'})
  assert.throws(()=>compile(start+'@js\nconst x=import("demo")\n@end\n<Text/>'),{code:'SYNTAX',line:7})
  assert.throws(()=>compile(start+'<Stack>\n@js\nconst x=1\n@end\n<Text/>\n</Stack>'),{code:'SYNTAX'})
})

test('later declarations do not retroactively shadow the first result',async t=>{
  const r=await render(t)
  r.source(start+'@js\nconst n=90\n@end\n<Value>{n}</Value>','closed')
  assert.equal(r.node('NumberField').p.value,4)
  assert.equal(r.node('Value').k[0],90)
})

test('the installed examples use ordinary Live syntax and the actual control events',async t=>{
  async function load(name) {
    const md=await readFile(new URL('../examples/live/'+name+'.md',import.meta.url),'utf8')
    const r=await render(t)
    r.source(md.split('```genui v1\n')[1].split('\n```')[0],'closed')
    return r
  }
  const meal=await load('便当')
  assert.equal(meal.node('Value').k[0],1444)
  meal.edit(meal.node('NumberField').id,45)
  assert.equal(meal.node('Value').k[0],1440)
  const night=await load('连星')
  assert.equal(night.node('Scene').p.alt.includes('亮星'),true)
  assert.ok(night.node('Group').events?.includes('onPress'))
})

test('named layout sizes stay usable in streamed content and have theme variables',async t=>{
  const {presets}=await import('../src/live/catalog.js')
  const css=await readFile(new URL('../src/live/view/base.css',import.meta.url),'utf8')
  for (const v of presets.space.split('|')) {
    assert(css.includes('--'+v+':') && css.includes('--r-'+v+':'))
  }
  const r=await render(t)
  r.source(start)
  r.edit(r.node('NumberField').id,9)
  r.source(start+'<Surface gap="xl" pad="xl" radius="xl"><Text muted>数量</Text><Value value={n}/></Surface>\n','closed')
  assert.equal(r.node('Surface').p.gap,'xl')
  assert.equal(r.node('Value').k[0],9)
})

test('optional DSH reference lists actual component signatures and supported SVG',async()=>{
  const {reference}=await import('../src/plugin/reference.js')
  const ref=reference()
  assert.equal(ref.name,'genui-reference')
  assert.match(ref.content,/RuleX\(value=number/)
  assert.match(ref.content,/Handle\(label=string, value=number\|point, onChange=/)
  assert.match(ref.content,/space 和 radius .*xs\|sm\|md\|lg\|xl/)
  assert.match(ref.content,/Text\(.*muted=boolean/)
  assert.match(ref.content,/Value\(.*muted=boolean/)
  assert.match(ref.content,/SVG 语法 .*animate/)
  assert.doesNotMatch(ref.content,/Image\(|\bshare=/)
})
