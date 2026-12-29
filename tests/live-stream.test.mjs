import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {checkpoints} from '../src/shared/live.js'
import {compile} from '../src/live/compiler.js'
import {createRuntime} from '../src/live/runtime.js'
import {validateTree} from '../src/live/validate.js'

test('script bodies and indented branches do not repeatedly wake the compiler',()=>{
  const js='@js\r\nfunction Local(){return <Stack>\r\n  <Text>值</Text>\r\n</Stack>}\r\n'
  assert.deepEqual(checkpoints(js),[])
  const first=js+'@end\r\n<Stack>\r\n<Local/>\r\n'
  const branch=first+'{true ? (\r\n  <Box>\r\n    <Local/>\r\n  </Box>\r\n'
  assert.deepEqual(checkpoints(branch),[first.length])
  assert.equal(compile(branch,'open').length,first.length)
  // There is no extra attempt at the rejected suffix on the next update.
  const bad=first+'<Box bad/>\n'
  assert.equal(compile(bad+'<Box','open',0,bad.length),null)
  assert.throws(()=>compile(bad,'closed',0,bad.length),{code:'SYNTAX'})
})

test('an inline result commits at the end of its paragraph, with stable positions',()=>{
  const script='@js\nconst [n,setN]=useState(3)\n@end\n'
  for (const nl of ['\n','\r\n','\r']) {
    const eol=s=>s.replaceAll('\n',nl)
    const result=eol(script+'合计 **{n*2} 元**。\n含税\n \t\n')
    for(let i=0;i<result.length;i++)assert.equal(compile(result.slice(0,i),'open'),null)
    const next=result+'<Row>'
    const frame=compile(next,'open')
    assert.equal(frame.length,result.length)
    assert.deepEqual(frame.sites,compile(next+'</Row>\n').sites.slice(0,frame.sites.length))
    for(const text of ['{n}','金额 \x60{n}\x60','金额 {/* 注释 */}','金额 \\{n\\}',
      '金额 {n+1','> 金额 {n}','- 金额 {n}','<Row>\n金额 {n}','~~~js\n金额 {n}']) {
      assert.equal(compile(eol(script+text+'\n\n')+'x','open'),null,text)
    }
    assert.equal(compile(eol(script+'合计 {n}\n---\n\n')+'x','open'),null)
  }
  const first='<Slider label="数量" value={3} onChange={()=>{}}/>\n\n'
  const tail='<Row>\n{1}\n\n'+'<Text>x</Text>\n'.repeat(5)
  assert.equal(compile(first+tail,'open').length,first.length)
})

test('loose paint is batched and a complete layer or binding flushes it',()=>{
  const scene='<Scene viewBox="0 0 100 100" alt="散点">\n'
  const dot='  <circle cx="10" cy="15" r="3"/>\n'
  const start=scene+dot.repeat(2)
  assert.deepEqual(checkpoints(start),[])
  for(const line of [dot,'\n','  <g><circle r="3"/></g>\n','  <Circle at={p.point} r={2}/>\n',
    '  <circle r="4" {...actions}/>\n','  {[1,2].map(x=><circle key={x} cx={x} r="2"/>)}\n']){
    assert.equal(checkpoints(start+line)[0],start.length+line.length)
  }
})

test('the first handle flushes a layer, but its attributes and nested marks do not',()=>{
  const pre='const [p,move]=useState([30,40])\n<Scene viewBox="0 0 100 100" alt="点">\n'
  const tag='  <Handle label="端点" value={p} onChange={move}'
  for (const mark of [
    tag+'/>',
    tag.replaceAll(' value','\n    value').replaceAll(' onChange','\n    onChange')+'\n  />',
    tag+'>\n'+'    <circle r="5"/>\n'.repeat(4)+'  </Handle>'
  ]) for (const eol of ['\n','\r\n','\r']) {
    const start=(pre+mark+'\n').replaceAll('\n',eol)
    const open=start+'  <circle'
    assert.deepEqual(checkpoints(open),[start.length])
    const early=compile(open,'open')
    assert.equal(early.length,start.length)
    assert.equal(early.sites.at(-1).name,'Handle')
    assert.deepEqual(early.sites,compile(open+' r="2"/>\n</Scene>').sites.slice(0,early.sites.length))
  }
})

test('stream hints and compiler agree on raw boundaries for every split of mixed newlines',()=>{
  const blocks=[
    '<Text>🌱</Text>\n\n', '<Text>二</Text> \r\n\t\r\n',
    '<Text>三</Text>\r \r', '<Text>四</Text>\n\r\n',
    '<Text>五</Text>\r\n\n', '<Text>六</Text>\n\n'
  ]
  const body=blocks.join('')+'<Text>未完'
  const ends=blocks.map((_,i)=>blocks.slice(0,i+1).join('').length)
  const complete=compile(blocks.join(''))
  for (let i=0;i<=body.length;i++) {
    const chunk=body.slice(0,i)
    const stable=i-Number(chunk.endsWith('\r'))
    const expected=ends.filter(end=>end<=stable)
    const hints=expected.slice()
    const next=blocks[expected.length]
    if (next) {
      const end=(expected.at(-1)??0)+next.match(/^.*?(?:\r\n?|\n)/)[0].length
      if (end<=stable) hints.push(end)
    }
    assert.deepEqual(checkpoints(chunk),hints.slice(-4).reverse())
    const partial=compile(chunk,'open')
    assert.equal(partial?.length,expected.at(-1))
    if (partial) assert.deepEqual(partial.sites,complete.sites.slice(0,partial.sites.length))
  }
})

test('nested prefixes use the real source offsets and preserve the final site order at every split',()=>{
  for (const eol of ['\n','\r\n','\r']) {
    const first=['@js','const s=\x60例子','@end','<Stack>','<Text/>','\x60',
      'const [n,set]=useState(0)','@end','<Theme>','  <Box>','    <Stack>',
      '      <Slider label="🌱" value={n} onChange={set} share="进度"/>',''].join(eol)
    const full=first+['      <Row>','        <Text>数量</Text>','        <Value>{n}</Value>',
      '      </Row>','    </Stack>','  </Box>','</Theme>','','结束'].join(eol)
    const final=compile(full)
    let committed=0
    for (let i=1;i<=full.length;i++) {
      const next=compile(full.slice(0,i),'open',committed)
      if (i===first.length+Number(eol==='\r')) assert.equal(next.length,first.length)
      if (!next) continue
      assert(next.length>=first.length && next.length>committed)
      assert.deepEqual(next.sites,final.sites.slice(0,next.sites.length))
      assert.deepEqual(next.shares,final.shares)
      assert(!next.sites.some(n=>n.name==='Text') || next.sites.some(n=>n.name==='Row'))
      committed=next.length
    }
    assert.equal(compile(full,'closed',committed).code,final.code)
  }
})

test('streaming only at candidate boundaries preserves active controls and validates the final tail',async t=>{
  const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
  const messages=[]
  const app=await createRuntime(wasm,m=>messages.push(m))
  t.after(app.dispose)
  let sourceRev=0
  const source=(body,phase='open')=>app.receive({type:'source',sourceRev:++sourceRev,phase,body})
  const frames=()=>messages.filter(m=>m.type==='frame').map(m=>m.frame)
  const last=()=>frames().at(-1)
  const ack=()=>app.receive({type:'ack',frameRev:last().frameRev})
  const find=tag=>[...validateTree(last().tree).values()].find(n=>n.tag===tag)
  const first='@js\nconst s=\x60\n<Text/>\n\n\x60\nconst [n,set]=useState(3)\n@end\n\n'+
    '<Slider label="读数" value={n} min={0} max={5} onChange={set}/>\n\n'
  const body=first+'<Stack>\n  <Text>当前</Text>\n\n  <Value>{n}</Value>\n</Stack>\n\n'
  source(body.slice(0,body.indexOf('const [n')))
  assert.equal(frames().length,0)
  source(first)
  const {id}=find('Slider')
  ack()
  app.receive({type:'event',event:{seq:1,target:id,kind:'onChange',value:0}})
  ack()
  source(body.slice(0,body.indexOf('  <Value>')))
  assert.equal(frames().length,3)
  assert.equal(find('Text').k[0],'当前')
  assert.equal(find('Value'),undefined)
  ack()
  source(body)
  assert.equal(find('Slider').id,id)
  assert.equal(find('Value').k[0],0)
  ack()
  source(body+'<Text>未完','closed')
  assert.equal(messages.at(-1).partial.code,'SYNTAX')
  assert(!messages.some(m=>m.type==='fault'))
  assert.equal(frames().length,4)
  app.receive({type:'event',event:{seq:2,target:id,kind:'onChange',value:4}})
  assert.equal(find('Value').k[0],4)
  assert.equal(messages.at(-1).partial.code,'SYNTAX')
})
