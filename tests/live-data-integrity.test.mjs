import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRuntime } from '../src/live/runtime.js'
import { verifyTree } from '../src/live/runtime-check.js'
import { validateTree } from '../src/live/validate.js'

const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))

async function run(t,body) {
  let frame,fault
  const app=await createRuntime(wasm,m=>{
    if(m.type==='frame')frame=m.frame
    if(m.type==='fault')fault=m.code
  })
  t.after(app.dispose)
  app.receive({type:'source',sourceRev:1,phase:'closed',body})
  return {
    get fault(){return fault},
    get frame(){assert.equal(fault,undefined,body);return frame},
    nodes(tag){return [...validateTree(this.frame.tree).values()].filter(n=>n.tag===tag)},
    act(target,kind,value){
      app.receive({type:'ack',frameRev:frame.frameRev})
      app.receive({type:'event',event:{target,kind,value,seq:frame.frameRev}})
    }
  }
}

test('explicit axes take record values through the shared chart checks',async t=>{
  const fields='values={[{day:1,count:2}]} x="day" y="count" alt="出勤" height={220}'
  for(const tag of ['LineChart','Plot']){
    const render=extra=>run(t,`<${tag} ${fields} ${extra}>${tag==='Plot'?'<LineMark/>':''}</${tag}>`)
    const p=(await render('')).nodes(tag)[0].p
    assert.deepEqual(p.data,[{day:1,count:2}])
    assert.equal(p.values,undefined)
    assert.equal(p.height,220)
    assert.equal(p.alt,'出勤')
    assert.equal((await render('data={[]}')).fault,'DATA')
  }
})

test('duplicate chart keys are diagnosed before the view can overwrite data',async t=>{
  for(const source of [
    '<LineChart series={[{name:"总额",values:[1,2]},{name:"总额",values:[5,9]}]}/>',
    '<Plot data={[{t:0,v:5}]} x="t" y={["v","v"]}><LineMark/></Plot>',
    '<Plot series={[{name:"a",values:[]},{name:"a",values:[]}]}><BarMark stack/></Plot>'
  ]) assert.equal((await run(t,source)).fault,'SERIES',source)
  const app=await run(t,'<LineChart series={[{name:"constructor",values:[1,null]},{name:"__proto__",values:[2,0]}]}/>')
  assert.deepEqual(app.nodes('LineChart')[0].p.series.map(s=>s.values),[[1,null],[2,0]])
})

test('missing fields and invalid record coordinates fail in both frame receivers',()=>{
  const cases=[
    ['LineChart',{series:[{name:'a',values:[1]},{name:'a',values:[2]}]},'SERIES'],
    ['Plot',{data:[{x:0,v:2}],x:'x',y:['v','v']},'SERIES'],
    ['LineChart',{data:[{x:1,v:2},{v:3}],x:'x',y:['v'],xType:'number'},'FIELD'],
    ['LineChart',{data:[{x:0}],x:'x',y:['toString']},'FIELD'],
    ['Table',{data:[{v:1}],columns:['absent']},'FIELD'],
    ['Table',{data:[{v:1}],columns:['v',{name:'v',unit:'元'}]},'DATA']
  ]
  for(const check of [verifyTree,validateTree]) for(const [tag,p,code] of cases){
    assert.throws(()=>check([{id:'n1',tag,p,events:[],k:[]}]),{code})
  }
})

test('missing and malformed sources have data diagnostics, including mark bindings',async t=>{
  for(const [source,code] of [
    ['<LineChart/>','DATA'],
    ['<LineChart series={[]}/>','DATA'],
    ['<LineChart series={[{name:"a",values:[1]},{name:"b",values:[]}]}/>','DATA'],
    ['<LineChart series={[{name:"a",get values(){throw 1}}]}/>','DATA'],
    ['<Table data={null} columns={["t"]}/>','DATA'],
    ['<Table data={[]} columns={Array(2)}/>','DATA'],
    ['<Table data={[{x:1}]} columns={["t"]}/>','FIELD'],
    ['<LineChart data={[{t:0,v:1},{v:2}]} x="t" xType="time" y="v"/>','FIELD'],
    ['<Plot><LineMark where={n=>n>0}/></Plot>','DATA'],
    ['<Plot values={[1,2]}><IntervalMark row="d" start="a" end="b"/></Plot>','DATA'],
    ['<Plot data={[{d:"一",a:0,b:2},{a:1,b:2}]} xDomain={[0,4]}><IntervalMark row="d" start="a" end="b"/></Plot>','FIELD'],
    ['<Plot values={[2,3]}><AreaMark lower="lo" upper="hi"/></Plot>','FIELD'],
    ['<Plot series={[{name:"lo",values:[2]},{name:"hi",values:[1]}]}><AreaMark lower="lo" upper="hi"/></Plot>','DATA']
  ]) assert.equal((await run(t,source)).fault,code,source)
})

test('empty input, explicit nulls and sparse measurements remain distinct from missing bindings',async t=>{
  const app=await run(t,`@js
const rows=[{id:0,t:1,v:0,detail:[1,2]},{id:"0",t:2,w:3},{id:2,t:3,v:null}]
const at=useInspect(rows,"id")
@end

<Table data={rows.slice(1)} columns={["v","w"]} inspect={at}/>
<Plot data={rows} x="t" xType="number" y={["v","w"]} inspect={at}><LineMark where={n=>n>=0}/></Plot>
<LineChart data={[]} x="t" y="v" inspect={at}/>
<LineChart series={[{name:"v",values:[]}]}/>
<LineChart values={[null,null]}/>
<LineChart values={[]}/>
<Table data={[]} columns={["x"]}/>
<Plot series={[{name:"lo",values:[null,1]},{name:"hi",values:[2,4]}]}><AreaMark lower="lo" upper="hi"/></Plot>
<Plot data={[{d:"一",a:1,b:2,text:"甲"},{d:"一",a:0,b:1}]} xDomain={[0,4]}>
  <IntervalMark row="d" rows={["一","二"]} start="a" end="b" label="text"/>
</Plot>
<LineChart data={[{t:null,v:1},{v:2},{t:"三",v:3}]} x="t" y="v"/>`)
  assert.equal(app.nodes('LineChart').length,5)
  assert.doesNotMatch(JSON.stringify(app.frame),/detail/)
  const [plot]=app.nodes('Plot')
  assert.deepEqual(plot.p.data,[{id:0,t:1,v:0},{id:'0',t:2,w:3},{id:2,t:3,v:null}])
  app.act(plot.id,'pin',0)
  assert.equal(app.nodes('Table')[0].p.inspect.pinned,0)
  assert.equal(app.frame.unbound,false)
})

test('interval scales follow the active rows, without overriding explicit bounds or leaking extra fields',async t=>{
  const app=await run(t,`@js
const rows=[{id:0,name:"甲",a:12,b:20,note:"private"},{id:1,name:"乙",a:-0.5,b:2}]
const [all,setAll]=useState(true)
const at=useInspect(rows,"id")
@end

<Switch label="全部" value={all} onChange={setAll}/>
<Plot data={all?rows:rows.slice(0,1)} inspect={at} unit="分钟">
  <IntervalMark row="name" start="a" end="b" format="number"/>
</Plot>
<Table data={rows} columns={["name"]} inspect={at}/>
<Plot data={rows} xDomain={[-2,40]}><IntervalMark row="name" start="a" end="b"/></Plot>
<Plot data={[]}><IntervalMark row="name" start="a" end="b" format="day"/></Plot>`)
  const [auto,fixed,empty]=app.nodes('Plot')
  assert.deepEqual(auto.p.xDomain,[-0.5,20])
  assert.deepEqual(fixed.p.xDomain,[-2,40])
  assert.deepEqual(empty.p.xDomain,[0,1])
  assert.doesNotMatch(JSON.stringify(app.frame),/private/)
  const incomplete=structuredClone(auto)
  delete incomplete.p.xDomain
  assert.throws(()=>validateTree([incomplete]),{code:'DATA'})
  app.act(auto.id,'pin',0)
  app.act(app.nodes('Switch')[0].id,'onChange',false)
  assert.deepEqual(app.nodes('Plot')[0].p.xDomain,[12,20])
  assert.equal(app.nodes('Table')[0].p.inspect.pinned,0)
  for (const [range,code] of [['a:2,b:2','DATA'],['b:2','FIELD'],['a:-1e308,b:1e308','DATA']]) {
    const failed=await run(t,`<Plot data={[{d:"甲",${range}}]}><IntervalMark row="d" start="a" end="b"/></Plot>`)
    assert.equal(failed.fault,code)
  }
})

test('joins use actual record keys, never a calculated table label or a positional series',async t=>{
  const setup='@js\nconst at=useInspect([{id:1}],"id")\n@end\n\n'
  for(const body of [
    '<Table data={[{id:"1"}]} columns={["id"]} inspect={at}/>',
    '<Table data={[{v:3}]} columns={[{name:"id",value:r=>1}]} inspect={at}/>',
    '<LineChart values={[1,2]} inspect={at}/>',
    '<Plot data={[{id:2,v:3}]} x="id" y="v" inspect={at}><LineMark/></Plot>'
  ]) assert.equal((await run(t,setup+body)).fault,'BINDING',body)
})

test('a filtered-out target reports only a flag, stays readable, and becomes interactive again',async t=>{
  const app=await run(t,`@js
const [show,set]=useState(false)
const at=useInspect(show?[{id:"private-id"}]:[],"id")
@end

<Press onPress={()=>set(!show)}>切换</Press>
<Press {...at.bind("private-id")}>详情</Press>
<Scene viewBox="0 0 40 40" alt="标记">
  <g label="点" {...at.bind("private-id")}><circle cx={20} cy={20} r={3}/></g>
</Scene>`)
  const [button,detail]=app.nodes('Press')
  assert.equal(app.frame.unbound,true)
  assert.doesNotMatch(JSON.stringify(app.frame),/private-id/)
  assert.deepEqual(detail.events,[])
  assert.deepEqual(app.nodes('Group')[0].events,[])
  app.act(button.id,'onPress')
  assert.equal(app.frame.unbound,false)
  assert(app.nodes('Press')[1].events.includes('seek'))
  assert(app.nodes('Group')[0].events.includes('pin'))
})

test('direct field descriptors preserve units and never project unrelated columns',async t=>{
  const app=await run(t,`@js
const rows=[{id:1,rate:0.2,n:8,private:[7]},{id:2,rate:0,n:12}]
const at=useInspect(rows,"id")
@end
<Table data={rows} columns={[{name:"rate",unit:"%"},{key:"n",unit:"人"}]} inspect={at}/>`)
  const [table]=app.nodes('Table')
  assert.deepEqual(table.p.columns,[{name:'rate',unit:'%'},{name:'n',unit:'人'}])
  assert.deepEqual(table.p.data,[{id:1,rate:0.2,n:8},{id:2,rate:0,n:12}])
  app.act(table.id,'pin',2)
  assert.equal(app.nodes('Table')[0].p.inspect.pinned,2)
  for(const column of ['{name:"n",key:"n"}','{key:"n",label:undefined}','{name:"n",value:null}',
    '{key:"missing"}','{name:"bad"}','{name:"n",format:"bad"}','{get name(){return "n"}}','{key:"n"},"n"']){
    assert((await run(t,'<Table data={[{n:42}]} columns={['+column+']}/>')).fault,column)
  }
})

test('field-free numeric data uses the standard sequence while empty intervals remain records',async t=>{
  const app=await run(t,`<LineChart data={[null,0,2]}/>

<Plot data={[1,2,null]}><DotMark where={n=>n>1}/></Plot>

<Plot data={[]}><LineMark where={n=>n>1}/></Plot>

<Plot data={[]} xDomain={[0,24]}><IntervalMark row="d" start="a" end="b"/></Plot>`)
  assert.deepEqual(app.nodes('LineChart')[0].p,{values:[null,0,2]})
  const [dots,empty,interval]=app.nodes('Plot')
  assert.deepEqual(dots.p.values,[1,2,null])
  assert.deepEqual(dots.k[0].p.where,[2])
  assert.deepEqual(empty.p.values,[])
  assert.deepEqual(interval.p.data,[])
  for(const attrs of ['data={[1,{}]}','data={[1,"2"]}','data={[1,2]} values={[3]}','data={[1,2]} x="t" y="v"',
    'data={[{x:1}]}','data={[1,NaN]}','data={Array.from({length:5001},()=>0)}']){
    assert((await run(t,'<LineChart '+attrs+'/>')).fault,attrs)
  }
})
