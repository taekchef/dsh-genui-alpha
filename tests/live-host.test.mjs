import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fences, assistantFences, liveSource, continues, continuesMessage, pendingAppend} from '../src/client/markdown.js'
import {capabilities} from '../src/shared/live.js'
import {receipts} from '../src/client/receipts.js'
import {segments, validateTree} from '../src/live/validate.js'
import {accepts} from '../src/live/runtime-check.js'

test('Live is opt-in. Writing and confirmed sharing independently require reading',()=>{
  for (const liveRead of [true,false,undefined,'true']) {
    for (const liveWrite of [true,false]) for (const liveShare of [true,false]) {
      const read = liveRead===true
      assert.deepEqual(capabilities({liveRead,liveWrite,liveShare}),{read,write:liveWrite&&read,share:liveShare&&read})
    }
  }
  assert.deepEqual(capabilities(),{read:false,write:false,share:false})
})

test('Live configuration retries transient reads once without overriding a host decision',async t=>{
  globalThis.__LIVE_MANIFEST__={id:'current',files:{}}
  t.after(()=>{delete globalThis.__LIVE_MANIFEST__})
  const {liveConfig}=await import('../src/client/live.js')
  const enabled=()=>Response.json({id:'current',read:true,share:true})
  const timeout=t.mock.method(AbortSignal,'timeout',()=>new AbortController().signal)
  let queue
  const request=t.mock.method(globalThis,'fetch',async ()=>{
    const reply=queue.shift()
    if (reply instanceof Error) throw reply
    return reply
  })
  async function check(expected,...replies) {
    const start=request.mock.callCount()
    queue=replies.slice()
    assert.deepEqual(await liveConfig(),expected)
    assert.equal(request.mock.callCount()-start,replies.length)
  }
  await check({share:true},enabled())
  for (const error of [new TypeError('offline'),new DOMException('timeout','TimeoutError'),
    new Response(null,{status:503})]) await check({share:true},error,enabled())
  await check(undefined,new TypeError('offline'),new Response(null,{status:502}))
  await check(undefined,new Response(null,{status:500}),Response.json({id:'current',read:false}))
  for (const reply of [new Response(null,{status:403}),new Response(null,{status:501}),
    new Response('{'),Response.json(null),Response.json({id:'current',read:false}),
    Response.json({id:'stale',read:true}),Response.json({id:'current',read:'true'})]) {
    await check(undefined,reply)
  }
  for (const [i,call] of request.mock.calls.entries()) {
    assert.deepEqual(timeout.mock.calls[i].arguments,[5000])
    assert.deepEqual(call.arguments,['api/genui/live/config',{cache:'no-store',signal:timeout.mock.calls[i].result}])
  }
})

for (const lang of ['genui','dsh-live']) test(lang+' requires a literal root v1 in an assistant text block and keeps code ordinals',()=>{
  const code=(lang,text='<Text>读数</Text>')=>'```'+lang+'\n'+text+'\n```'
  const sample=code(lang+' v1')
  for (const info of [lang,lang+' snapshot',lang+' v1.0',lang.toUpperCase()+' v1',lang.replace('i','&#105;')+' v1']) {
    assert.equal(fences(code(info))[0].live,false,info)
  }
  const text=[
    code('js','1'), code('dsh-ui','<b>好</b>'), code(lang+' v2'), code(lang+' v1 extra'),
    code(lang+' v&#49;'),sample.replace(/^/gm,'> '),'- 内容\n\n'+sample.replace(/^/gm,'  '),
    '````md\n'+sample+'\n````'
  ].join('\n\n')
  const node={kind:'assistant-step',data:{blocks:[
    {kind:'tool',text:sample},{kind:'text',text},{kind:'reasoning',text:sample},{kind:'text',text:sample}
  ]}}
  const items=assistantFences(node)
  assert.equal(items.length,9)
  assert.deepEqual(items.filter(x=>x.live),[items[8]])
  assert.equal(items[8].part,3)
  assert.equal(items[1].lang,'dsh-ui')
  assert.deepEqual(assistantFences({...node,visibility:'hidden'}),[])
  assert.deepEqual(assistantFences({...node,kind:'user'}),[])
})

test('old and new fences can occur side by side without promoting a snapshot or unversioned source',()=>{
  const text=[
    '~~~genui v1','<Text>第一段</Text>','~~~',
    '```genui','{"status":"current"}','```',
    '```dsh-live v1','<Text>第二段</Text>','```'
  ].join('\n')
  const items=assistantFences({kind:'assistant-step',data:{blocks:[{kind:'text',text}]}})
  assert.deepEqual(items.map(x=>[x.lang,x.live,x.closed]),[
    ['genui',true,true],['genui',false,true],['dsh-live',true,true]
  ])
})

test('repeated scans can reuse a running parse only while the visible text and block ordinals agree',()=>{
  const cache=new WeakMap()
  const body='```genui v1\n<Text>正在写</Text>\n\n'
  const blocks=[{kind:'tool'},{kind:'text',text:body}]
  const node={kind:'assistant-step',data:{status:'running',blocks}}
  const read=()=>assistantFences(node,cache)
  const initial=read()
  assert.equal(read(),initial)
  node.visibility='hidden'
  assert.deepEqual(read(),[])
  node.visibility='visible'
  blocks[1].text+='```'
  assert.equal(read()[0].closed,true)
  assert.equal(initial[0].closed,false)
  blocks[0]={kind:'text',text:'```js\n1\n```'}
  assert.equal(read()[1].part,1)
  blocks[1].kind='reasoning'
  assert.deepEqual(read(),[])
  blocks.shift()
  blocks[0].kind='text'
  assert.equal(read()[0].part,0)
})

for (const lang of ['genui','dsh-live']) test(lang+' streaming checks DOM agreement and provisional closing lines',()=>{
  const raw='```'+lang+' v1\r\n<Text>文字</Text>\r\n\r\n'
  const body='<Text>文字</Text>\n\n'
  const get=s=>fences(raw+s)[0]
  assert.equal(get('').body,body)
  assert.equal(liveSource(get(''),'<Text>别的</Text>','running'),undefined)
  assert.equal(liveSource(get(''),'','running'),undefined)
  assert.equal(liveSource(get('正文'),body,'running').body,body)
  assert.equal(liveSource(get('正文\n```'),body,'settled'),undefined)
  for (const tail of ['','`','``','```','```x','> ```','    ```']) {
    const item=get(tail)
    assert.equal(liveSource(item,item.html,'running').phase,'open')
    if (tail!=='```') assert.equal(liveSource(item,item.html,'settled').phase,'stopped')
  }
  const closed=get('```')
  assert.equal(liveSource(closed,closed.html,'interrupted').phase,'stopped')
  assert.equal(liveSource(closed,closed.html,'settled').settled,true)
  assert.equal(liveSource(get('```\n后文'),closed.html,'running').phase,'closed')
  for(const tail of ['','`','``','```']) {
    const item=get(tail)
    assert(continues(liveSource(item,item.html,'running'),liveSource(closed,closed.html,'settled')))
  }
  assert(!continues({body:'<Text>旧</Text>',phase:'open'},{body:'<Text>新</Text>',phase:'closed'}))
})

test('a delayed durable anchor preserves one verified reply, never a different reply',()=>{
  const block={}
  const source={body:'<Text>结果</Text>',phase:'closed',settled:true}
  const slot={anchor:16+2/3,block,running:false,source}
  const active={...slot,running:true,source:{body:'<Text>',phase:'open',settled:false}}
  assert(continuesMessage(active,block,19,false,source))
  assert(continuesMessage(active,block,slot.anchor,false,source))
  assert(continuesMessage(slot,block,19,false,source))
  assert(!continuesMessage(slot,{},19,false,source))
  assert(!continuesMessage(slot,block,19,false,{...source,body:source.body+'改写'}))
  assert(!continuesMessage(slot,block,19,false,{...source,settled:false}))
  assert(!continuesMessage(slot,block,slot.anchor,true,source))
  assert(!continuesMessage({...slot,anchor:18},block,19,false,source))
  for(const next of [16,17.5,NaN,Infinity])assert(!continuesMessage(slot,block,next,false,source))
})

test('settlement can wait on a stale DOM prefix without executing unwitnessed or changed content',()=>{
  const old={phase:'open',body:'<Text>旧</Text>\n\n'}
  const full=fences('```dsh-live v1\n'+old.body+'追加\n```')[0]
  const dom=old.body.trimEnd()+'\n'
  assert.equal(liveSource(full,dom,'settled'),undefined)
  assert(pendingAppend(old,full,dom))
  assert(pendingAppend({...old,body:full.body+'\n``'},full,full.body+'\n`'))
  assert(!pendingAppend(old,full,''))
  assert(!pendingAppend(old,full,dom.replace('旧','改写')))
  assert(!pendingAppend(old,{...full,body:full.body.replace('旧','改写')},dom))
  assert(!pendingAppend({...old,phase:'closed'},full,dom))
})

const node=(id,tag,p={},k=[],events=[])=>({id,tag,p,k,events})
test('host limits images, style vocabulary, drawing and action shapes before sending any frame',()=>{
  const scene=(...k)=>node('n1','Scene',{box:[0,0,100,50],alt:'位置'},k)
  const point={...node('n2','Circle',{at:[30,20],r:4,fill:'accent'},[],['onCommit']),
    links:{at:'d4'},drag:{id:'d4',label:'可移动点'}}
  const index=validateTree([scene(point)])
  assert.equal(accepts(index.get('n2'),'onCommit',[30,50]),true)
  assert.equal(accepts(index.get('n2'),'onCommit',[30,51]),false)
  assert.equal(segments('M0 0 5 12l2-2 Q0 1 2 4 Z'),5)
  for (const path of ['M0 0 5','L1 0','M1 2,','M1 2#','M0 0H1e999','M0 0A1 2 3 4 5 6 7','M0 0'+'L1 1'.repeat(8192)]) {
    assert.throws(()=>segments(path))
  }
  for (const bad of [
    node('n4','div'),node('n5','Image',{asset:'https://example.invalid',alt:'远程'}),
    node('n3','Text',{dangerouslySetInnerHTML:'a'}),node('n1','Box',{fill:'url(x)'}),
    node('n1','Text',{size:-12}),node('n1','Value',{digits:21}),node('n1','Grid',{min:NaN}),
    scene(point,point),scene(node('n3','Group',{transform:[1,0,0,1,0,0]},[point])),
    node('n1','Disclosure',{label:'隐藏',open:false},[node('n3','Press',{},['提交'],['onPress'])])
  ]) assert.throws(()=>validateTree([bad]))
})

function journal() {
  let offered,revoked=0
  const r=receipts(str=>offered=str,()=>revoked++)
  const slider=value=>node('n1','Slider',{share:'份数',value},[],['onChange'])
  function paint(value,seq,eligible=['n1'],extra={}) {
    r.painted({throughSeq:seq,invalidated:[],...extra},new Map([['n1',slider(value)]]),eligible)
  }
  paint(10,0)
  const edit=(value=0,seq=1)=>r.input(slider(10),{value,seq,kind:'onChange'})
  const commit=(value=0,seq=1)=>r.commit({target:'n1',value,seq})
  return {r,edit,paint,commit,get offered(){return offered},get revoked(){return revoked}}
}
test('eligibility needs the same native final value, applied sequence and painted control, then confirmation',()=>{
  const j=journal()
  assert(!j.r.confirm())
  j.edit()
  j.commit(2)
  j.paint(0,0)
  assert(!j.offered)
  j.commit()
  assert(!j.offered)
  j.paint(0,1)
  assert(j.offered.includes('0'))
  assert(!j.r.valid({份数:0},['n1']))
  assert.equal(j.r.confirm(),'{"份数":0}')
  assert(j.r.valid({份数:0},['n1']))
  assert(!j.r.valid({份数:0},[]))
  assert(!j.r.valid({份数:1},['n1']))
  j.edit(10,2)
  j.paint(10,2)
  j.commit(10,2)
  assert.equal(j.revoked,1)
  assert(!j.offered)
})
test('removal, hiding, coalesced disable, script changes and a Field cannot reauthorize old data',()=>{
  for (const revoke of [
    j=>j.r.reset(),j=>j.r.cleared(),j=>j.paint(0,2,[]),
    j=>j.paint(0,2,['n1'],{invalidated:['n1']}),j=>j.paint(3,2),
    j=>j.paint(0,2,['n1'],{hasField:true})
  ]) {
    const j=journal()
    j.edit()
    j.paint(0,1)
    j.commit()
    assert(j.r.confirm())
    revoke(j)
    j.paint(0,3)
    assert(!j.r.confirm())
    assert(!j.r.valid({份数:0},['n1']))
  }
  const j=journal()
  j.paint(10,1,['n1'],{hasField:true})
  j.edit(2,2)
  j.commit(2,2)
  j.paint(2,2)
  assert(!j.r.confirm())
})
