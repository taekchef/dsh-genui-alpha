import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {compile} from '../src/live/compiler.js'
import {createRuntime} from '../src/live/runtime.js'
import {validateTree} from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
async function fixture(t){
  const messages=[]
  const runtime=await createRuntime(wasm,m=>messages.push(m))
  t.after(runtime.dispose)
  function paint(input){
    messages.length=0
    runtime.receive(input)
    const f=messages.find(m=>m.type==='frame')?.frame
    assert.ok(f,JSON.stringify(messages))
    const nodes=[...validateTree(f.tree).values()]
    runtime.receive({type:'ack',frameRev:f.frameRev})
    return {tree:f.tree,nodes,hasField:f.hasField}
  }
  let sourceRev=0
  return {paint,source:(body,phase='closed')=>paint({type:'source',body,phase,sourceRev:++sourceRev})}
}
const component=body=>'@js\nfunction Layout(){return '+body+'}\n@end\n<Layout/>'
const tags=items=>items.map(n=>n.tag??n)

test('numeric comparisons stay text in Markdown without rewriting JSX, code or a streaming suffix',async t=>{
  const {source}=await fixture(t)
  const first='<Text>0<x<10，x<=3，y<-1，z<.5。</Text>\n\n'
  const [label]=source(first,'open').tree
  assert.equal(label.k.join(''),'0<x<10，x<=3，y<-1，z<.5。')
  const final=source(first+'若 x<1，`x<2`，{1<2?"对":"错"}。\n\n<Checkbox>确认</Checkbox>')
  assert.equal(final.tree[0].id,label.id)
  assert.deepEqual(final.tree[1].k[1].k,['x<2'])
  assert.equal(final.tree[1].k[3],'对')
  assert.equal(final.tree[2].p.label,'确认')
  assert.throws(()=>compile(first+'<Unknown/>'),{code:'NAME',line:3})
  assert.equal(compile(first+'<Text>半段','open').length,first.length)
})

test('formatting between structural children does not introduce extra items in JSX or Markdown',async t=>{
  const layout=`<Grid>
  <Split> <Theme> <Text> left </Text> <Value> {/* value */} {4} </Value> </Theme> </Split>
  <Plot values={[2,3]}> <LineMark/> <DotMark/> </Plot>
  <Scene alt="名" viewBox="0 0 100 100"> <g> <text x="5" y="10">甲</text> <circle r="4"/> </g> </Scene>
  <Field label="数"> {/* title */} <Slider value={4} onChange={()=>{}}/> </Field>
  <Stack><Text>上</Text> <Value> 3 </Value></Stack>
</Grid>`
  for(const src of [layout,component(layout)]){
    const {tree:[grid],nodes,hasField}=(await fixture(t)).source(src)
    assert.deepEqual(tags(grid.k),['Split','Plot','Scene','Slider','Stack'])
    assert.deepEqual(tags(nodes.find(n=>n.tag==='Theme').k),['Text','Value'])
    assert.deepEqual(tags(nodes.find(n=>n.tag==='Group').k),['Label','Circle'])
    assert.deepEqual(tags(nodes.find(n=>n.tag==='Plot').k),['LineMark','DotMark'])
    assert.deepEqual(tags(nodes.find(n=>n.tag==='Stack').k),['Text','Value'])
    assert.equal(nodes.find(n=>n.tag==='Slider').p.label,'数')
    assert.equal(hasField,false)
  }
})

test('explicit spaces and meaningful inline separators survive, invalid placements stay invalid',async t=>{
  const layout='<Grid><Text><Text>A</Text> <Text>B</Text></Text>{" "}<Text>C</Text>&#32;<Text>D</Text></Grid>'
  for(const src of [layout,component(layout)]){
    const {tree:[grid]}=(await fixture(t)).source(src)
    assert.deepEqual(tags(grid.k),['Text',' ','Text',' ','Text'])
    assert.deepEqual(tags(grid.k[0].k),['Text',' ','Text'])
  }
  for(const src of [
    '<Field label="项"> {/* comment */} <Slider value={2} onChange={()=>{}}/> <Switch value={true} onChange={()=>{}}/> </Field>',
    '<Press> <Stack> <Press>嵌套</Press> </Stack> </Press>',
    '<Text>前 <Surface>块</Surface> 后</Text>',
    '<Heading>前 <Surface>块</Surface> 后</Heading>',
    '文字 <circle r="2"/> 文字'
  ])assert.throws(()=>compile(src),{code:'CHILD'},src)
  assert.throws(()=>compile(component('<Meter value={1}>{" "}</Meter>')),{code:'CHILD'})
})

test('Stack keeps an interpolated sentence together regardless of line breaks or syntax',async t=>{
  const text='还有 {3} 天，需 <Value>{4}</Value> 份'
  for(const src of ['<Stack>'+text+'</Stack>','<Stack>\n'+text+'\n</Stack>',component('<Stack>'+text+'</Stack>')]){
    const {tree:[stack]}=(await fixture(t)).source(src)
    assert.deepEqual(tags(stack.k),['Text'])
    assert.deepEqual(tags(stack.k[0].k),['还有 ',3,' 天，需 ','Value',' 份'])
  }
  const {tree:[stack]}=(await fixture(t)).source('<Stack>\n**甲** **乙** {2}\n</Stack>')
  assert.deepEqual(tags(stack.k[0].k),['Bold',' ','Bold',' ',2])
})

test('decimal literals may omit the leading zero without interpreting expression strings',async t=>{
  for(const src of ['<Value>.5</Value>',component('<Value>+.5</Value>'),'<Value>-.50</Value>']){
    const {tree:[v]}=(await fixture(t)).source(src)
    assert.deepEqual(v.k,[src.includes('-.')?-.5:.5])
  }
})

test('only implicit Markdown paragraphs release nested blocks, keeping live identity on append',async t=>{
  const {source,paint}=await fixture(t)
  const prefix=`@js
function Card({children}){
  const [n,set]=useState(1)
  return <Surface><Slider label={children} value={n} onChange={set}/></Surface>
}
@end
原来有 {1} 件
<Card>数量</Card>
按需调整。

`
  const first=source(prefix,'open')
  const slider=first.nodes.find(n=>n.tag==='Slider')
  assert.deepEqual(tags(first.tree),['原来有 ',1,' 件\n','Surface','\n按需调整。'])
  paint({type:'event',event:{seq:1,kind:'onChange',target:slider.id,value:3}})
  const second=source(prefix+'正文 <Value>{3}</Value> 件。\n\n结论\n<Surface>一览</Surface>\n后记')
  assert.equal(second.nodes.find(n=>n.id===slider.id).p.value,3)
  assert.deepEqual(tags(second.tree.slice(-4)),['Paragraph','结论\n','Surface','\n后记'])
})

test('the SVG alias admits the same state and complete streaming layers as Scene',()=>{
  const row='<Grid columns={2}>\n<svg aria-label="轮廓" viewBox="0 0 100 100"><ellipse rx="16" ry="20"/></svg>\n'
  assert.equal(compile(row,'open').length,row.length)
  const declaration='const [p,set]=useState([4,5])\n'
  for(const wrapper of ['', '<Viewport>\n']){
    const head=declaration+wrapper+'<svg viewBox="0 0 10 10" aria-label="线段">\n'
    const prefix=head+'<Handle label="点" value={p} onChange={set}/>\n'
    const part=compile(prefix,'open')
    assert.equal(part.length,prefix.length)
    assert.deepEqual(part.sites.map(s=>s.name),['Handle'])
    assert.equal(compile(prefix+'<g>\n<circle r="1"/>\n','open').length,prefix.length)
    const layer=prefix+'{[1,2].map(x=><circle key={x} cx={x} r={1}/>)}\n'
    const closed=layer+'</svg>'+(wrapper?'\n</Viewport>':'')
    assert.equal(compile(layer,'open').code,compile(closed).code)
    assert.throws(()=>compile(layer+'</Scene>'),{code:'SYNTAX'})
  }
})

test('SVG labels keep mathematical delimiters as ink, without changing Markdown or evaluating text twice',async t=>{
  const {source,paint}=await fixture(t)
  const src=`@js
const [n,set]=useState(3)
@end
外层 *斜体* 与 **加粗**。

<Slider label="半径" value={n} onChange={set}/>
<svg viewBox="0 0 440 150" aria-label="乘式">
  <text>π*{n}*{n}</text>
  <text>k**2**m + _a_ + ***b*** &amp; {"{n}"}</text>
  <Label at={[90,120]}>
    2*3*4
  </Label>
</svg>`
  const result=source(src.replaceAll('\n','\r\n'))
  const labels=nodes=>nodes.filter(n=>n.tag==='Label').map(n=>n.k.join(''))
  assert.deepEqual(labels(result.nodes),['π*3*3','k**2**m + _a_ + ***b*** & {n}','2*3*4'])
  assert.deepEqual(tags(result.tree[0].k),['外层 ','Emphasis',' 与 ','Bold','。'])
  const target=result.nodes.find(n=>n.tag==='Slider').id
  assert.equal(labels(paint({type:'event',event:{seq:1,target,kind:'onChange',value:5}}).nodes)[0],'π*5*5')
  assert.throws(()=>compile(src.replace('π*{n}*{n}','*<Text>嵌套</Text>*')),{code:'CHILD'})
  assert.throws(()=>compile(src.replace('π*{n}*{n}','*{useState(3)}*')),{code:'HOOK'})
})
