import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRuntime } from '../src/live/runtime.js'
import { accepts,verifyTree } from '../src/live/runtime-check.js'
import { validateTree } from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
const scene=body=>'<Scene viewBox="0 0 100 60" alt="区域">'+body+'</Scene>'
const dot='<circle cx="20" cy="20" r="8"/>'

test('a single expanded SVG text child can name a pressable group',async t=>{
  const app=await run(t,`@js
const [n,change]=useState(0)
function Title({value}){return <text>已点 {value} 次</text>}
@end
<Scene viewBox="0 0 80 80" alt="计数">
  <g onPress={()=>change(n+1)}><rect width="40" height="12"/><Title value={n}/></g>
  <g onPress={()=>change(0)} label="归零"><text>重置</text></g>
</Scene>`)
  const [first,second]=app.nodes('Group')
  assert.equal(first.p.label,'已点 0 次')
  assert.equal(second.p.label,'归零')
  assert.ok(app.act(first,'onPress',null))
  assert.equal(app.nodes('Group')[0].p.label,'已点 1 次')
  for(const inside of [dot,'<text> </text>','<text>甲</text><text>乙</text>'])
    assert.equal((await run(t,scene('<g onPress={()=>{}}>'+inside+'</g>'))).fault,'PROP')
})
const press=body=>'<g label="操作" onPress={()=>{}}>'+body+'</g>'
const drag=`@js
const [p,set]=useState([20,20])
const d=useDrag(p,{label:"端点",onCommit:set})
@end

`
const handle='<circle cx={p[0]} cy={p[1]} r="5" {...d.bind}/>'

async function run(t,body) {
  let frame,fault,rejected,seq=0
  const app=await createRuntime(wasm,m=>{
    if (m.type==='frame') frame=m.frame
    if (m.type==='fault') fault=m.code
    if (m.type==='idle') rejected=m.rejected
  })
  t.after(app.dispose)
  app.receive({type:'source',body,phase:'closed',sourceRev:1})
  return {
    get fault(){return fault},
    get tree(){
      assert.equal(fault,undefined)
      return frame.tree
    },
    nodes(tag){return [...validateTree(this.tree).values()].filter(n=>n.tag===tag)},
    act(node,kind,value) {
      app.receive({type:'ack',frameRev:frame.frameRev})
      app.receive({type:'event',event:{target:node.id,kind,value,seq:++seq}})
      assert.equal(fault,undefined)
      return !rejected
    }
  }
}

test('a Scene region receives a payload-free press and revokes hidden or disabled actions',async t=>{
  const app=await run(t,`@js
const [open,show]=useState(false)
const [on,set]=useState(false)
function Toggle() {
  return <g label="标记" selected={on} onPress={()=>set(!on)}><g>${dot}</g></g>
}
@end

<Disclosure label="查看" open={open} onChange={show}>
  <Scene viewBox="0 0 100 60" alt="分区">
    <Toggle/>
    <Group label="取消" disabled={!on} onPress={()=>set(false)}>${dot}</Group>
  </Scene>
</Disclosure>`)
  const groups=()=>app.nodes('Group')
  const [details]=app.nodes('Disclosure')
  assert(!accepts(groups()[0],'onPress'))
  assert(app.act(details,'onChange',true))
  const [toggle,passive,cancel]=groups()
  assert.deepEqual(toggle.events,['onPress'])
  assert(!accepts(passive,'onPress'))
  assert(!app.act(cancel,'onPress'))
  assert(!app.act(toggle,'onPress',1))
  assert(!app.act(toggle,'onChange',true))
  assert(app.act(toggle,'onPress'))
  assert(groups()[0].p.selected)
  assert(app.act(cancel,'onPress'))
  assert(!groups()[0].p.selected)
  assert(app.act(details,'onChange',false))
  assert(!app.act(toggle,'onPress'))
  assert.deepEqual(groups().map(g=>g.events),[[],[],[]])
})

test('buttons cannot overlap other actions in the same subtree or receive DOM attributes',async t=>{
  const prefix=drag.replace('@end','const at=useInspect([{id:1}],"id",{pin:false})\n@end')
  const bound=body=>'<g {...at.bind(1)}>'+body+'</g>'
  for (const invalid of [
    '<g onPress={()=>{}}/>','<g label=" " onPress={()=>{}}/>','<g label="操作" disabled/>',
    '<g label={"a".repeat(161)} onPress={()=>{}}/>','<g label="操作" selected="true" onPress={()=>{}}/>',
    '<g label="操作" onPress={()=>{}} {...d.bind}/>',press('<g>'+press(dot)+'</g>'),
    press('<Theme accent="teal">'+bound(dot)+'</Theme>'),bound(press(dot)),press(handle),
    '<g onClick={()=>{}}/>',dot.replace('/>',' onPress={()=>{}}/>')
  ]) {
    const app=await run(t,prefix+scene(invalid))
    assert.equal(app.fault,'PROP',invalid)
  }
})

test('worker and host agree on region shape and count each press against the shared action budget',()=>{
  const group={id:'n2',tag:'Group',p:{label:'操作'},events:['onPress'],k:[]}
  const tree=(...k)=>[{id:'n1',tag:'Scene',p:{box:[0,0,100,50],alt:'区域'},events:[],k}]
  const many=Array.from({length:513},(_,i)=>({...group,id:'n'+(2+i)}))
  for (const inspect of [verifyTree,validateTree]) {
    inspect(tree(...many.slice(0,512)))
    assert.throws(()=>inspect(tree(...many)))
    for (const change of [
      {p:{}},{p:{label:'禁用',disabled:true}},{events:[]},{events:['onPress','onPress']},
      {events:['onChange']},{tag:'Circle',p:{at:[2,4],r:2}},{k:[{...group,id:'n3'}]}
    ]) assert.throws(()=>inspect(tree({...group,...change})))
  }
})

test('a label names a record on a drawn group without requiring an extra action',async t=>{
  const data=`@js
const rows=[{id:0,v:2}]
const at=useInspect(rows,"id")
@end

${scene('<g label="第一段" {...at.bind(0)}>'+dot+'</g>')}

<Table data={rows} columns={["v"]} inspect={at}/>`
  const app=await run(t,data)
  const [group]=app.nodes('Group')
  assert.equal(group.p.label,'第一段')
  assert(!accepts(group,'onPress',null))
  assert(app.act(group,'pin',0))
  assert.equal(app.nodes('Table')[0].p.inspect.pinned,0)
  const hover=await run(t,data.replace('rows,"id"','rows,"id",{pin:false}'))
  assert.deepEqual(hover.nodes('Group')[0].events,['seek','leave'])
  for (const label of ['label=" "', 'label={"x".repeat(161)}','label="一" selected', 'label="一" onPress={()=>{}}']) {
    assert.equal((await run(t,data.replace('label="第一段"',label))).fault,'PROP')
  }
})

test('one row collection feeds a chart, table and a drawing with hover plus an independent press',async t=>{
  const data=`@js
const rows=[{id:1,v:12,xy:[25,20],note:"private"},{id:2,v:8,xy:[50,30],note:"private"}]
const [choice,set]=useState(0)
const at=useInspect(rows,"id",{pin:false})
@end

<Scene viewBox="0 0 100 60" alt="stations">
  {rows.map(r=><g key={r.id} label={"站"+r.id} onPress={()=>set(r.id)} {...at.bind(r.id)}>
    <circle cx={r.xy[0]} cy={r.xy[1]} r={4}/>
  </g>)}
</Scene>

<LineChart data={rows} x="id" y="v" inspect={at}/>

<Table data={rows} columns={["v"]} inspect={at}/>

<Value>{choice}</Value>`
  const app=await run(t,data)
  const [g]=app.nodes('Group')
  assert.doesNotMatch(JSON.stringify(app.tree),/private|xy/)
  assert.deepEqual(app.nodes('LineChart')[0].p.y,['v'])
  assert(app.act(g,'seek',1))
  assert.equal(app.nodes('Table')[0].p.inspect.current,1)
  assert(!app.act(g,'pin',1))
  assert(app.act(g,'onPress'))
  assert(app.act(g,'leave'))
  assert.equal(app.nodes('LineChart')[0].p.inspect.current,null)
  assert.equal(app.nodes('Value')[0].k[0],1)
  assert.equal((await run(t,data.replace('pin:false','pin:true'))).fault,'PROP')
  assert.equal((await run(t,data.replace('y="v"','y="xy"'))).fault,'DATA')
})

test('inspect indexes original nested records by typed own key and transmits only their IDs',async t=>{
  const data=`@js
const rows=[{id:0,details:{free:[2,4]}},{id:"0",details:{free:[3,5]}}]
const at=useInspect(rows,"id",{fallback:0})
@end

`
  const app=await run(t,data+scene('<g {...at.bind("0")}>'+dot+'</g>')+`

<Value>{at.display.details.free[0]}</Value>

<Table data={rows} columns={["id",{name:"数量",value:r=>r.details.free.length}]} inspect={at}/>`)
  const [g]=app.nodes('Group')
  assert.equal(app.nodes('Value')[0].k[0],2)
  assert(!app.act(g,'pin',0))
  assert(app.act(g,'pin','0'))
  assert.equal(app.nodes('Value')[0].k[0],3)
  assert.equal(app.nodes('Table')[0].p.inspect.pinned,'0')
  assert.doesNotMatch(JSON.stringify(app.tree),/details|free/)
  for (const [body,expected] of [
    [data.replace('id:"0"','id:0')+'ok','KEY'],
    [data.replace('id:"0"','get id(){throw "EXEC"}')+'ok','KEY'],
    [data.replace('id:"0"','id:{}')+'ok','KEY'],
    [data+'<Table data={rows} columns={["details"]}/>','DATA'],
    [data+'<LineChart data={rows} x="id" y={["id"]}/>','DATA']
  ]) assert.equal((await run(t,body)).fault,expected)
})

test('an SVG center matching useDrag shares its link, bounds and transform checks',async t=>{
  const app=await run(t,drag+scene('<line a={[0,0]} b={d.point}/>'+handle))
  const origin=await run(t,drag.replace('[20,20]','[20,0]')+scene(handle.replace('cy={p[1]}','')))
  assert.deepEqual(origin.nodes('Circle')[0].p.at,[20,0])
  assert(origin.act(origin.nodes('Circle')[0],'onCommit',[30,40]))
  assert.deepEqual(origin.nodes('Circle')[0].p.at,[30,40])
  const implicit=await run(t,drag+scene('<circle r={5} {...d.bind}/>'))
  assert.deepEqual(implicit.nodes('Circle')[0].p.at,[20,20])
  const [circle]=app.nodes('Circle')
  assert.equal(app.nodes('Line')[0].links.b,circle.links.at)
  assert(!app.act(circle,'onCommit',[101,40]))
  assert(app.act(circle,'onCommit',[100,40]))
  assert.deepEqual(app.nodes('Circle')[0].p.at,[100,40])
  assert.deepEqual(app.nodes('Line')[0].p.b,[100,40])
  for (const invalid of [
    handle.replace('p[0]','p[0]+1'),handle.replace('cy={p[1]}','cy={0}'),
    handle.replace('cx={p[0]}','cx="0x14"'),'<g transform="translate(5)">'+handle+'</g>'
  ]) assert.equal((await run(t,drag+scene(invalid))).fault,'PROP')
})

test('Grid caps, single-choice lists and task checkboxes use the same validated inputs',async t=>{
  const app=await run(t,`@js
const [item,pick]=useState(null)
const [done,set]=useState(false)
@end

<Grid columns={2}>
  <Select label="科目" presentation="list" value={item} onChange={pick}
    options={[{label:"甲",value:1},{label:"乙",value:"1",disabled:true}]}/>
  <Checkbox label="完成" presentation="task" value={done} onChange={set}/>
</Grid>`)
  const [list]=app.nodes('Select'), [task]=app.nodes('Checkbox'), [grid]=app.nodes('Grid')
  assert(!app.act(list,'onChange','1'))
  assert(app.act(list,'onChange',1))
  assert(app.act(task,'onChange',true))
  assert.equal(app.nodes('Select')[0].p.value,1)
  assert.equal(app.nodes('Checkbox')[0].p.value,true)
  const patch=(n,p)=>[{...n,p:{...n.p,...p}}]
  for (const inspect of [verifyTree,validateTree]) {
    inspect(patch(grid,{columns:4096}))
    for (const columns of [0,-1,1.5,4097,'2px','2.5','4097']) assert.throws(()=>inspect(patch(grid,{columns})))
    for (const presentation of ['list','segments','menu']) for (const searchable of [true,false]) {
      const base={presentation,searchable}
      inspect(patch(list,base))
      const multi=patch(list,{...base,multiple:true,value:[1]})
      inspect(multi)
      assert(accepts(multi[0],'onChange',[]))
      for(const value of [1,['1'],[1,1],[2],null]){
        assert(!accepts(multi[0],'onChange',value))
        assert.throws(()=>inspect(patch(list,{...base,multiple:true,value})))
      }
    }
    assert.throws(()=>inspect(patch(list,{presentation:'task'})))
    assert.throws(()=>inspect(patch(task,{presentation:'list'})))
  }
})

test('linked single selects display external values but only emit enabled presets',async t=>{
  const app=await run(t,`@js
const [n,setN]=useState(4)
const presets=[{label:"四",value:4},{label:"五",value:5}]
@end
<Stack>
  <Slider label="数量" min={2} max={8} value={n} onChange={setN}/>
  <Select label="快捷" presentation="segments" options={presets} value={n} onChange={setN}/>
  <Select label="列表" presentation="list" options={presets} value={n} onChange={setN}/>
  <Select label="菜单" options={presets} value={n} onChange={setN}/>
  <Select label="搜索" searchable options={presets} value={n} onChange={setN}/>
  <Value>{n*2}</Value>
</Stack>`)
  const [slider]=app.nodes('Slider')
  const ids=app.nodes('Select').map(n=>n.id)
  for (let i=0;i<ids.length;i++) {
    assert(app.act(slider,'onChange',6))
    const presets=app.nodes('Select')
    assert.deepEqual(presets.map(n=>n.id),ids)
    assert(presets.every(n=>n.p.value===6))
    assert.deepEqual(app.nodes('Value')[0].k,[12])
    for (const bad of [6,7,'4',null,[4]]) assert(!app.act(presets[i],'onChange',bad))
    assert(app.act(presets[i],'onChange',5))
    assert.equal(app.nodes('Slider')[0].p.value,5)
    assert.deepEqual(app.nodes('Value')[0].k,[10])
  }
})

test('external single values do not relax type, disabled, duplicate or multi-select checks',()=>{
  const options=[{label:'四',value:4},{label:'五',value:5,disabled:true}]
  const select=(value,extra={})=>({id:'n1',tag:'Select',k:[],events:['onChange'],
    p:{label:'数量',value,options,...extra}})
  for(const inspect of [verifyTree,validateTree]){
    for(const value of [null,4,6])inspect([select(value)])
    const text=select('other',{options:[{label:'甲',value:'a'}]})
    inspect([text])
    assert(!accepts(text,'onChange','other'))
    assert(accepts(text,'onChange','a'))
    const disabled={...select(6,{disabled:true}),events:[]}
    inspect([disabled])
    assert(!accepts(disabled,'onChange',4))
    assert(!accepts(select(6),'onChange',5))
    inspect([select(4.5)])
    assert(!accepts(select(4.5),'onChange',4.5))
    for(const value of [5,'4','6',false,{},[],[4],undefined])assert.throws(()=>inspect([select(value)]))
    for(const value of [[6],[4,5],[4,4],['4'],null,4])assert.throws(()=>inspect([select(value,{multiple:true})]))
    for(const choices of [[],[...options,options[0]],[options[1]]])assert.throws(()=>inspect([select(6,{options:choices})]))
  }
})

test('a drag point works as an ordinary pair in calculations and as a linked endpoint',async t=>{
  const body=drag.replace('@end',`const [x,y]=d.point
const read=([a,b])=>a+b
@end`)
  const app=await run(t,body+scene('<Line a={[0,0]} b={d.point}/><circle cx={x} cy={y} r="5" {...d.bind}/>')+'\n\n<Value>{read(d.point)}</Value>')
  const [handle]=app.nodes('Circle')
  assert.equal(app.nodes('Line')[0].links.b,handle.links.at)
  assert.equal(app.nodes('Value')[0].k[0],40)
  assert(app.act(handle,'onCommit',[31,42]))
  assert.deepEqual(app.nodes('Circle')[0].p.at,[31,42])
  assert.equal(app.nodes('Value')[0].k[0],73)
})

test('a local SVG component moves as one handle, keeping its children in local space',async t=>{
  const body=drag.replace('@end',`function Mark(){
  return <g {...d.bind}><circle r="5"/><text>河</text></g>
}
@end`)
  const app=await run(t,body+scene('<Mark/><Line a={[0,0]} b={d.point}/>'))
  const [mark]=app.nodes('Group')
  assert.deepEqual(mark.p.at,[20,20])
  assert.equal(mark.drag.id,app.nodes('Line')[0].links.b)
  assert(!app.act(mark,'onCommit',[90,61]))
  assert(app.act(mark,'onCommit',[80,45]))
  assert.deepEqual(app.nodes('Group')[0].p.at,[80,45])
  assert.deepEqual(app.nodes('Line')[0].p.b,[80,45])
  for(const type of ['Circle','Label'])assert.deepEqual(app.nodes(type)[0].p.at,[0,0])
  for(const invalid of [
    '<g transform="scale(2)"><Mark/></g>', '<g at={[10,5]}><Mark/></g>',
    '<g {...d.bind}>'+press(dot)+'</g>', '<g {...d.bind} label="位置" drag="a"/>',
    '<g {...d.bind} at={[5,2]}/>', '<g {...d.bind}><Line a={d.point} b={[0,0]}/></g>'
  ])assert.equal((await run(t,body+scene(invalid))).fault,'PROP',invalid)
})

test('only a visible active source in this view can provide a typed drop value',async t=>{
  const app=await run(t,`@js
const [value,set]=useState("-")
const [show,toggle]=useState(true)
const [next,switchKey]=useState(false)
function Source(){
  return <Box drag={next?2:0} label="甲">甲</Box>
}
function receive(key){set(typeof key+key)}
@end

<Surface label="目标" onDrop={receive} drag="自己">
  <Disclosure label="展开" open={show} onChange={toggle}>
    <Source/>
    <Box label="锁定" disabled drag={1}>乙</Box>
  </Disclosure>
</Surface>

<Scene viewBox="0 0 100 60" alt="区域">
  <g label="丙" drag="0" onDrop={receive}>${dot}</g>
  <g label="无效" disabled onDrop={receive}>${dot}</g>
</Scene>

<Text>{value}</Text>

<Switch label="更新来源" value={next} onChange={switchKey}/>`)
  const [target]=app.nodes('Surface'),[first,locked]=app.nodes('Box'),[both,off]=app.nodes('Group')
  const read=()=>app.nodes('Text')[0].k[0]
  for(const id of [target.id,locked.id,0,'0','n999',{},null])assert(!app.act(target,'onDrop',id))
  assert(!app.act(off,'onDrop',first.id))
  assert(!app.act(first,'onDrop',both.id))
  assert.equal(read(),'-')
  assert(app.act(target,'onDrop',both.id))
  assert.equal(read(),'string0')
  assert(app.act(both,'onDrop',first.id))
  assert.equal(read(),'number0')
  assert(app.act(app.nodes('Switch')[0],'onChange',true))
  const updated=app.nodes('Box')[0]
  assert.notEqual(updated.id,first.id)
  assert(!app.act(target,'onDrop',first.id))
  assert(app.act(target,'onDrop',updated.id))
  assert.equal(read(),'number2')
  assert(app.act(app.nodes('Disclosure')[0],'onChange',false))
  assert(!app.act(target,'onDrop',updated.id))
  assert(!accepts(target,'onDrop',updated.id,validateTree(app.tree)))
})

test('a drop cannot masquerade as another action or an arbitrary payload',async t=>{
  for(const invalid of [
    '<Box drag="a"/>', '<Surface label="无" onDrop="noop"/>','<Box label="A" drag={{id:"a"}}/>',
    '<Surface label="A" drag=" "/>',scene('<g label="甲" drag={0} onPress={()=>{}}/>'),
    scene('<g label="甲" drag={0}>'+press(dot)+'</g>'),scene(press('<g label="乙" onDrop={()=>{}}/>'))
  ])assert(['KEY','PROP'].includes((await run(t,invalid)).fault),invalid)
})
