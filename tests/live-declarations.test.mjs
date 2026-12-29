import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {compile} from '../src/live/compiler.js'
import {createRuntime} from '../src/live/runtime.js'
import {validateTree} from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
const state='const [n,save]=useState(3)\n'
const control='<Slider label="份数" min={0} max={10} value={n} onChange={save}/>'
async function boot(t){
  const messages=[]
  const app=await createRuntime(wasm,m=>messages.push(m))
  t.after(app.dispose)
  return message=>{
    messages.length=0
    app.receive(message)
    const f=messages.find(m=>m.type==='frame')?.frame
    assert.ok(f,JSON.stringify(messages))
    app.receive({type:'ack',frameRev:f.frameRev})
    return [...validateTree(f.tree).values()]
  }
}

test('only a matching control promotes a complete leading const block to state',()=>{
  const first=state+'<Stack>\n<Text>配方</Text>\n'+control+'\n'
  for(const eol of ['\n','\r\n']){
    const prefix=first.replaceAll('\n',eol)
    for(let i=1;i<prefix.length;i++) assert.equal(compile(prefix.slice(0,i),'open'),null)
    const early=compile(prefix,'open')
    assert.equal(early.length,prefix.length)
    assert.deepEqual(early.sites.map(s=>s.name),['Text','Slider'])
    assert.deepEqual(compile(prefix+'</Stack>').sites.slice(0,2),early.sites)
  }
  for(const line of [
    '<Text>示例</Text>', control.replace('save','other'),control.replace('value={n}','value={3}'),
    '~~~jsx\n'+control+'\n~~~', '`'+control+'`'
  ]) assert.ok(compile(state+'\n'+line).sites.some(s=>s.name==='Paragraph'),line)
  for(const line of ['let x=3','const x=Math.random()','const x=sideEffect()','const x=window.x'])
    assert.ok(compile(state+line+'\n\n'+control).sites.some(s=>s.name==='Paragraph'),line)
})

test('a reader edit survives appends and updates following Markdown including a table',async t=>{
  const paint=await boot(t)
  const first='const price=2;\n\n'+state+'const cost=Math.ceil(price*n)\n<Stack>\n'+control+'\n'
  const start=paint({type:'source',body:first,phase:'open',sourceRev:1})
  const id=start.find(n=>n.tag==='Slider').id
  paint({type:'event',event:{target:id,kind:'onChange',seq:1,value:5}})
  const second=first+'\n合计 **{cost} 元**。\n\n'
  const end=second+'</Stack>\n\n| 项目 | 金额 |\n|---|---:|\n| 订单 | **{cost}** |'
  for(const [body,phase,sourceRev] of [[second,'open',2],[end,'closed',3]]){
    const result=paint({type:'source',body,phase,sourceRev})
    assert.equal(result.find(n=>n.id===id).p.value,5)
    assert.equal(result.find(n=>n.tag==='Stack').k.length,2)
    assert.equal(result.find(n=>n.tag==='Bold').k[0],10)
    if(phase==='closed'){
      const cells=result.filter(n=>n.tag==='MarkdownCell')
      assert.equal(cells.length,4)
      assert.deepEqual(cells[3].k[0].k,[10])
      assert.equal(cells[3].p.align,'right')
    }
  }
})

test('paired checkboxes and disclosures share the normal state pipeline',async t=>{
  const paint=await boot(t)
  const nodes=paint({type:'source',phase:'closed',sourceRev:1,body:`const [ok,toggle]=useState(true)
const [show,change]=useState(false)
<Checkbox label="甲" checked={ok} onChange={toggle}/>
<Disclosure label="乙" open={show} onChange={change}>文本</Disclosure>`})
  assert.equal(nodes.find(n=>n.tag==='Checkbox').p.value,true)
  assert.equal(nodes.find(n=>n.tag==='Disclosure').p.open,false)
})

test('Stack preserves Markdown paragraphs across interpolations and transparent scopes',async t=>{
  const paint=await boot(t)
  const first=state+'<Stack>\n'+control+'\n<Theme>\n<>\n**单价** {n}\n\n'
  const partial=paint({type:'source',body:first,phase:'open',sourceRev:1})
  const id=partial.find(n=>n.tag==='Slider').id
  const sentence=partial.find(n=>n.tag==='Text')
  assert.equal(sentence.k[0].tag,'Bold')
  assert.deepEqual(sentence.k.slice(1),[' ',3])
  paint({type:'event',event:{target:id,kind:'onChange',seq:1,value:5}})
  const second=first+'两件 {n * 2} 元。\n按两件计。\n\n'
  const end=second+'下一段\n\n</>\n</Theme>\n<Text>甲</Text><Text>乙</Text>\n</Stack>'
  for(const [body,phase,sourceRev] of [[second,'open',2],[end,'closed',3]]){
    const nodes=paint({type:'source',body,phase,sourceRev})
    assert.equal(nodes.find(n=>n.id===id).p.value,5)
    const [a,b,...rest]=nodes.filter(n=>n.tag==='Text')
    assert.equal(a.id,sentence.id)
    assert.deepEqual(a.k.slice(1),[' ',5])
    assert.deepEqual(b.k,['两件 ',10,' 元。\n按两件计。'])
    if(phase==='closed')assert.deepEqual(rest.map(n=>n.k),[['下一段'],['甲'],['乙']])
  }
})

test('a block returned by an interpolation stays outside an implicit text span',async t=>{
  const paint=await boot(t)
  const body='@js\nfunction Test(){return <Theme><Box>块</Box></Theme>}\nconst panel=<Test/>\n@end\n'+
    '<Stack>\n之前 {panel} 之后\n\n提示 {true && <Box>显式</Box>}。\n</Stack>'
  const nodes=paint({type:'source',body,phase:'closed',sourceRev:1})
  assert.deepEqual(nodes.find(n=>n.tag==='Stack').k.map(c=>c.tag??c),['之前 ','Theme',' 之后','提示 ','Box','。'])
  assert.throws(()=>compile('<Text __liveProse>示例</Text>'),{code:'PROP'})
  assert.throws(()=>compile('<Text><Box/></Text>'),{code:'CHILD'})
})

test('TeX groups are literal in Markdown and stay out of JS and code examples',async t=>{
  const paint=await boot(t)
  const body='\\[\n\\text{数量} = 2 \\times (n-1)\n\\]\n\n行内 \\(a^{2}\\) 和 `\\(b^{3}\\)`。\n\n<Text>{"x"}</Text>'
  const nodes=paint({type:'source',phase:'closed',sourceRev:1,body})
  assert.deepEqual(nodes.filter(n=>n.tag==='Formula').map(n=>[n.p.display,n.k[0]]),[
    [true,'\\text{数量} = 2 \\times (n-1)'],[false,'a^{2}']
  ])
  assert.deepEqual(nodes.find(n=>n.tag==='Code').k,['\\(b^{3}\\)'])
  assert.throws(()=>compile('<Formula/>'),{code:'NAME'})
  assert.throws(()=>compile('<MarkdownCell/>'),{code:'NAME'})
})
