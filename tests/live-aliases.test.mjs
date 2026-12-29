import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compile } from '../src/live/compiler.js'
import { createRuntime } from '../src/live/runtime.js'
import { verifyTree } from '../src/live/runtime-check.js'
import { validateTree } from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function run(t,body,phase='closed') {
  let frame,fault
  const app=await createRuntime(wasm,m=>{
    if(m.type==='frame')frame=m.frame
    if(m.type==='fault')fault=m.code
  })
  t.after(app.dispose)
  app.receive({type:'source',sourceRev:1,body,phase})
  return {
    get fault(){return fault},
    nodes(tag){
      assert.equal(fault,undefined)
      return [...validateTree(frame.tree).values()].filter(n=>n.tag===tag)
    },
    send(m){
      app.receive({type:'ack',frameRev:frame.frameRev})
      app.receive(m)
    }
  }
}

test('Text and Value share semantic color spelling with drawings only at the source boundary',async t=>{
  const app=await run(t,`@js
function Readout(props){return <Value {...props}/>}
@end
<Text color="accent">方向</Text>
<Readout label="朝向" value={45} color="muted"/>`)
  assert.deepEqual(app.nodes('Text').map(n=>n.p.tone),['accent'])
  assert.deepEqual(app.nodes('Value').map(n=>n.p.tone),['muted'])
  assert.equal(app.nodes('Value')[0].p.label,'朝向')
  assert.throws(()=>compile('<Text color="body" tone="accent"/>'),{code:'PROP'})
  for (const s of ['<Value {...{tone:"accent"}} color="body">{1}</Value>','<Text color="url(x)"/>','<Value label={42}>{1}</Value>']) {
    assert.equal((await run(t,s)).fault,'PROP')
  }
  assert.throws(()=>validateTree([{id:'n1',tag:'Text',p:{color:'body'},events:[],k:['正文']}]),{code:'PROP'})
})

test('Grid min accepts decimal widths with or without px only on the source path',async t=>{
  const app=await run(t,`@js
const width="150"
function Cells(props){return <Grid {...props}/>}
@end

<Grid min="200px"/>
<Grid min="150"/>
<Grid min={width+"px"}/>
<Cells min={"125.5px"}/>
<Grid min={1000000}/>`)
  assert.deepEqual(app.nodes('Grid').map(n=>n.p.min),[200,150,150,125.5,1000000])
  const tree=p=>[{tag:'Grid',id:'n1',p,k:[],events:[]}]
  assert.throws(()=>validateTree(tree({min:'200px'})),{code:'PROP'})
  assert.throws(()=>verifyTree(tree({columns:'2'})),{code:'PROP'})
  for(const min of [0,1000001,'','0px','-2','1000001px','20%','2em','20px extra','0x10',true,[10]]){
    assert.throws(()=>verifyTree(tree({min})),{code:'PROP'})
  }
})

test('streaming Grid only uses known valid minimum widths',()=>{
  for(const min of ['"200px"','{"150"}','{"125.5px"}','{125}']){
    const body='<Grid columns={2} min='+min+'>\n<Press onPress={()=>{}}>确认</Press>\n'
    assert.equal(compile(body,'open').code,compile(body+'</Grid>').code)
  }
  for(const min of ['{width}','"0px"','"1em"','"1000001px"']){
    assert.equal(compile('<Grid columns={2} min='+min+'>\n<Press onPress={()=>{}}>确认</Press>\n','open'),null)
  }
})

test('Value accepts one numeric source across MDX, JSX, forwarding and streaming',async t=>{
  const body=`@js
const [n,set]=useState(0)
function Result(props){return <Value {...props} unit="件"/>}
@end

<Slider label="数量" min={0} max={10} value={n} onChange={set}/>
<Value value={n} unit="件"/>
<Result value={n}/>

`
  const app=await run(t,body,'open')
  const values=()=>app.nodes('Value').map(n=>[n.p,n.k])
  assert.deepEqual(values(),[[{unit:'件'},[0]],[{unit:'件'},[0]]])
  app.send({type:'event',event:{target:app.nodes('Slider')[0].id,kind:'onChange',seq:1,value:4}})
  app.send({type:'source',sourceRev:2,phase:'closed',body:body+'<Value unit="件">{n}</Value>\n<Value value={null}/>'})
  assert.deepEqual(values(),[[{unit:'件'},[4]],[{unit:'件'},[4]],[{unit:'件'},[4]],[{},[]]])
})

test('Value conflicts and invalid data stay rejected, including via spreads and wire frames',async t=>{
  assert.throws(()=>compile('<Value value={2}>{1}</Value>'),{code:'CHILD'})
  assert.throws(()=>compile('<Value value={2} value={1}/>'),{code:'PROP'})
  for(const source of [
    '<Value {...{value:1}}>{null}</Value>', '<Value value="2"/>',
    '<Value value={undefined}/>','<Value value={true}/>','<Value value={[1]}/>','<Value value={Infinity}/>'
  ])assert.equal((await run(t,source)).fault,'CHILD',source)
  const forged=[{tag:'Value',id:'n1',p:{value:9},k:[2],events:[]}]
  for(const validate of [verifyTree,validateTree])assert.throws(()=>validate(forged))
})

test('Table field labels project only displayed scalar cells and the inspection key',async t=>{
  const app=await run(t,`@js
const rows=[{id:1,t:0,v:2,private:[9]},{id:2,t:3},{id:3,t:4,v:null}]
const at=useInspect(rows,"id")
@end

<Table data={rows} columns={["t",{key:"v",label:"水位",unit:"cm"},{name:"序",value:r=>r.id+1}]} inspect={at} sortable/>`)
  const [node]=app.nodes('Table')
  assert.deepEqual(node.p.columns,['t',{name:'水位',unit:'cm'},'序'])
  assert.deepEqual(node.p.data,[{t:0,水位:2,序:2,id:1},{t:3,水位:null,序:3,id:2},{t:4,水位:null,序:4,id:3}])
  app.send({type:'event',event:{target:node.id,kind:'pin',seq:1,value:2}})
  assert.equal(app.nodes('Table')[0].p.inspect.pinned,2)
})

test('boolean checked is a single input, including on a forwarded control',async t=>{
  const app=await run(t,`@js
const [done,setDone]=useState(false)
function Item(p){return <Checkbox presentation="task" {...p}/>}
@end

<Stack>
  <Item label="已完成" checked={done} onChange={setDone}/>
  <Switch label="联动" checked={done} onChange={setDone}/>
</Stack>`)
  const [task]=app.nodes('Checkbox')
  assert.equal(task.p.value,false)
  assert(!Object.hasOwn(task.p,'checked'))
  app.send({type:'event',event:{target:task.id,kind:'onChange',value:true,seq:1}})
  assert.equal(app.nodes('Switch')[0].p.value,true)
  assert.equal(app.nodes('Checkbox')[0].p.value,true)
  for (const tag of ['Switch','Checkbox']) {
    const control=props=>'<'+tag+' label="布尔" onChange={()=>{}} '+props+'/>'
    assert.throws(()=>compile(control('checked={true} value={false}')),{code:'PROP'})
    for (const attrs of ['checked="false"','checked={1}','checked={null}','checked={true} {...{value:false}}']) {
      assert.equal((await run(t,control(attrs))).fault,'PROP')
    }
  }
  assert.throws(()=>compile('<Field label="填写" checked={false} value="x" onChange={()=>{}}/>'),{code:'PROP'})
})

test('Table rejects ambiguous labels, missing fields, accessors and non-scalar cells',async t=>{
  for(const [row,column] of [
    ['{x:1}', '{key:"x",label:"量",value:r=>100}'],
    ['{x:1}', '{key:"x",label:"量",name:"额"}'],
    ['{x:1}', '{key:"x",label:"量"},"量"'],
    ['{x:1}', '{key:"y",label:"量"}'],
    ['{x:1}', '{key:"toString",label:"量"}'],
    ['{x:1}', '{key:"x",get label(){throw 1}}'],
    ['{x:1,量:3}', '{key:"x",label:"量"}'],
    ['{get x(){throw 1}}', '{key:"x",label:"量"}'],
    ['{x:[1]}', '{key:"x",label:"量"}']
  ]){
    const source='<Table data={['+row+']} columns={['+column+']}/>'
    assert.equal((await run(t,source)).fault,'DATA',source)
  }
})

test('local JSX keys can name fractional ticks without weakening record or input keys',async t=>{
  const app=await run(t,`@js
const [flip,set]=useState(false)
const ticks=[-0.5,0,0.5,"0.5"]
@end

<Press onPress={()=>set(!flip)}>换序</Press>
<Scene viewBox="0 0 80 50" alt="刻度">
  {(flip?ticks.reverse():ticks).map(x=><text key={x} x={40+Number(x)*20} y={20}>{x}</text>)}
</Scene>`)
  const ids=()=>app.nodes('Label').map(n=>n.id)
  const before=ids()
  assert.equal(new Set(before).size,4)
  app.send({type:'event',event:{target:app.nodes('Press')[0].id,kind:'onPress',seq:1}})
  assert.deepEqual(ids(),before.reverse())
  for(const ticks of ['[.5,.5]','[NaN]','[Infinity]','[9007199254740992]']){
    assert.equal((await run(t,'<Stack>{'+ticks+'.map(x=><Text key={x}>项</Text>)}</Stack>')).fault,'KEY')
  }
  assert.equal((await run(t,'@js\nconst a=useInspect([{id:.5}],"id")\n@end\n<Text>A</Text>')).fault,'KEY')
  assert.equal((await run(t,'<Box drag={.5} label="小数">项</Box>')).fault,'KEY')
})

test('Press accepts composed labels and maintains one action through transparent wrappers',async t=>{
  const app=await run(t,`@js
const [n,set]=useState(1)
function Amount({n}){return <Stack><Text>合计</Text><Row><Value value={n}/><Text>次</Text></Row></Stack>}
@end

<Press onPress={()=>set(n+1)} label="增加"><Theme><Amount n={n}/></Theme></Press>`)
  assert.equal(app.nodes('Row').length,1)
  const [press]=app.nodes('Press')
  app.send({type:'event',event:{target:press.id,kind:'onPress',seq:1}})
  assert.deepEqual(app.nodes('Value')[0].k,[2])
  assert.equal(app.nodes('Press')[0].id,press.id)
  for(const bad of ['<Press>嵌套</Press>', '<Switch value={true} label="开" onChange={()=>{}}/>','<Field label="名称" value="x" onChange={()=>{}}/>']){
    assert.throws(()=>compile('<Press><Stack><Theme>'+bad+'</Theme></Stack></Press>'),{code:'CHILD'})
    assert.equal((await run(t,`@js\nfunction Bad(){return ${bad}}\n@end\n<Press><Stack><Bad/></Stack></Press>`)).fault,'CHILD')
  }
  assert.throws(()=>compile('<Press><Text><Press>隐藏</Press></Text></Press>'),{code:'CHILD'})
  const inner={tag:'Press',id:'n3',p:{},k:[],events:[]}
  const forged=[{tag:'Press',id:'n1',p:{},events:[],k:[{tag:'Text',id:'n2',p:{},events:[],k:[inner]}]}]
  for(const validate of [verifyTree,validateTree])assert.throws(()=>validate(forged))
})
