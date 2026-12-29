import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRuntime} from '../src/live/runtime.js'
import {accepts,verifyTree,validateTree} from '../src/live/runtime-check.js'

const make=(options,value=null,rest={})=>({
  id:'n1',tag:'Select',events:['onChange'],k:[],p:{label:'选项',value,options,...rest}
})
function source(...args){
  return verifyTree([make(...args)]).nodes.get('n1')
}

test('short value arrays use the existing responsive group and respect explicit choices',()=>{
  const values=['近','中','远']
  const items=values.map(value=>({label:value,value}))
  const picker=source(values,'中')
  assert.deepEqual(picker.p.options,items)
  assert.equal(picker.p.presentation,'segments')
  assert(accepts(picker,'onChange','远'))
  assert(!accepts(picker,'onChange','1'))
  assert.equal(source([0,1]).p.presentation,'segments')
  assert.equal(source([0,1,2,3,4]).p.presentation,'segments')
  for (const args of [
    [items],[['单项']],[[0,1,2,3,4,5]],[values,null,{searchable:true}],[values,[],{multiple:true}]
  ])assert.equal(source(...args).p.presentation,undefined)
  for(const presentation of ['menu','list','segments'])
    assert.equal(source(values,null,{presentation}).p.presentation,presentation)
  assert.throws(()=>validateTree([make(values)]),{code:'PROP'})
  validateTree([picker])
})

test('decimal presets stay exact without broadening record keys, inactive choices or external values',()=>{
  const scale=source([0,0.75,1,1.25],0.75)
  assert.deepEqual(scale.p.options.map(o=>o.label),['0','0.75','1','1.25'])
  for(const value of [0,0.75,1,1.25])assert(accepts(scale,'onChange',value))
  for(const value of [true,null,'1',0.750001,1.5,[1],NaN,Infinity])
    assert(!accepts(scale,'onChange',value))
  const multi=source([0,0.5],[],{multiple:true})
  assert(accepts(multi,'onChange',[0,0.5]))
  assert(!accepts(multi,'onChange',[0.5,0.5]))
  const disabled=make([{value:0,label:'零'},{value:0.5,label:'半档',disabled:true}],0)
  validateTree([disabled])
  assert(!accepts(disabled,'onChange',0.5))
  for (const values of [[],[''],['   '],[1,1],[0,'0'],[false,1],[1,null],[NaN],[Infinity],
                       [Number.MAX_SAFE_INTEGER+1],Array.from({length:5001},(_,i)=>i)])
    assert.throws(()=>source(values),{code:'PROP'})
  const between=source([1,2],1.5)
  assert(!accepts(between,'onChange',1.5))
  assert(accepts(between,'onChange',2))
  for(const value of ['1',false])assert.throws(()=>source([1,2],value),{code:'PROP'})
})

test('a leading empty placeholder only represents an unselected single choice',()=>{
  const first={label:'请选择…',value:''}
  const option={label:'乙',value:'b',detail:'第二项'}
  const choices=[first,option]
  const empty=source(choices,'')
  assert.equal(empty.p.value,null)
  assert.deepEqual(empty.p.options,[option])
  assert(accepts(empty,'onChange','b'))
  for(const value of ['',null])assert(!accepts(empty,'onChange',value))
  assert.equal(source(choices,'b').p.value,'b')
  assert.equal(source(choices,'',{presentation:'list'}).p.value,null)
  assert.throws(()=>validateTree([make(choices,'')]),{code:'PROP'})
  for(const args of [
    [[first]],[[option],''],[[option,first]],[[first,first,option]],
    [choices,[],{multiple:true}],
    [[{...first,disabled:false},option]],[[{value:'',label:4},option]]
  ])assert.throws(()=>source(...args),{code:'PROP'})
})

test('a local component can pass a live scale before the rest of a reply arrives',async t=>{
  const wasm=await readFile(new URL(import.meta.resolve('@jitl/quickjs-wasmfile-release-sync/wasm')))
  let frame,fault
  const app=await createRuntime(wasm,m=>{
    if(m.type==='frame')frame=m.frame
    if(m.type==='fault')fault=m.code
  })
  t.after(app.dispose)
  const body=`@js
const [speed,setSpeed]=useState(1)
const rates=[3,4,5].map(t=>t/4)
function Scale(props){return <Select label="倍速" options={rates} {...props}/>}
@end

<Scale value={speed} onChange={setSpeed}/>

`
  app.receive({type:'source',sourceRev:1,body,phase:'open'})
  assert.equal(fault,undefined)
  const [picker]=validateTree(frame.tree).values()
  assert.equal(picker.p.presentation,'segments')
  app.receive({type:'ack',frameRev:frame.frameRev})
  app.receive({type:'event',event:{target:picker.id,kind:'onChange',value:1.25,seq:1}})
  app.receive({type:'ack',frameRev:frame.frameRev})
  app.receive({type:'source',sourceRev:2,phase:'closed',body:body+'<Value>{60/speed}</Value>'})
  assert.equal(fault,undefined)
  const [control,result]=validateTree(frame.tree).values()
  assert.equal(control.id,picker.id)
  assert.equal(control.p.value,1.25)
  assert.deepEqual(result.k,[48])
})

test('boolean and partially labelled choices preserve types, disabled flags and record boundaries',()=>{
  const toggle=source([{value:false,label:'净额'},{value:true,label:'总额'}],false)
  assert.equal(toggle.p.value,false)
  assert.deepEqual(toggle.p.options.map(o=>o.value),[false,true])
  assert(accepts(toggle,'onChange',false))
  assert(accepts(toggle,'onChange',true))
  for(const v of ['false','true',0,1])assert(!accepts(toggle,'onChange',v))
  const partial=source([0,1,{value:2,label:'加急',detail:'次日送到',disabled:true}],1)
  assert.equal(partial.p.presentation,undefined)
  assert.deepEqual(partial.p.options[0],{value:0,label:'0'})
  assert.equal(partial.p.options[2].detail,'次日送到')
  assert(!accepts(partial,'onChange',2))
  assert(accepts(partial,'onChange',0))
  const multi=source([true,false],[false],{multiple:true})
  assert(accepts(multi,'onChange',[true,false]))
  assert(!accepts(multi,'onChange',[false,false]))
  assert.throws(()=>source([false,{value:false,label:'重复'}],false))
  assert.throws(()=>validateTree([make([true,false],false)]))
  const item={id:'n1',tag:'Press',p:{inspect:{key:'id',pin:false,item:false}},k:['x'],events:['seek','leave']}
  assert.throws(()=>validateTree([item]))
})
