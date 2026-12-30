import test from 'node:test'
import assert from 'node:assert/strict'
import { connect, current, selection, observeSends } from '../src/client/connection.js'
import { mailbox } from '../src/plugin/mailbox.js'
import { valid, size, limit } from '../src/shared/protocol.js'

const packet = (sessionId, id, n=1) => ({sessionId, id, views:[{view:'用量',state:{n}}]})
const arm = (box, sessionId='a') => box.put({sessionId,watch:true})
const signal = new AbortController().signal
test('current uses one list snapshot, with no extra session observers or ambiguous selection',()=>{
  const byId={a:{retainedBy:{sidebar:1}},b:{retainedBy:{mainView:1}}}
  const ctx={sessions:{list:{getSnapshot:()=>({ids:['a','b'],byId})}}}
  assert.equal(current(ctx),'b')
  byId.a.retainedBy.mainView=1
  assert.equal(current(ctx),undefined)
  byId.a.retainedBy.mainView=byId.b.retainedBy.mainView=0
  assert.equal(current(ctx),undefined)
})
test('both halves can arrive first, a duplicate beacon cannot replay, sessions do not share a request', async()=>{
  const box = mailbox()
  arm(box)
  const before = box.take('a','same',signal)
  box.put(packet('b','same',7))
  box.put(packet('a','same'))
  assert.deepEqual(await before,packet('a','same').views)
  assert.deepEqual(await box.take('b','same',signal),packet('b','same',7).views)
  assert.equal(box.put(packet('a','same')),false)
  assert.equal(await box.take('a','same',signal),null)
})
test('timeout, abort, cancellation and expiry drop late state instead of reassigning it',async()=>{
  let now = 100
  const box = mailbox({clock:()=>now, lifetime:100, grace:5})
  arm(box)
  assert.ok(box.expected('a','late'))
  assert.equal(await box.take('a','late',signal),null)
  assert.equal(box.expected('a','late'),false)
  assert.equal(box.expected('b','normal'),false)
  assert.equal(box.put(packet('a','late')),false)
  const cancel = new AbortController()
  const abort = box.take('a','stop',cancel.signal)
  cancel.abort()
  assert.equal(await abort,null)
  const wait = box.take('a','discard',signal)
  box.discard('a','discard')
  assert.equal(await wait,null)
  box.put(packet('a','expired'))
  now += 101
  box.sweep()
  assert.equal(await box.take('a','expired',signal),null)
  assert.equal(await box.take('b','unused',signal),null)
  box.close()
})
test('only valid message-bound semantic objects or data-free handshakes pass',()=>{
  assert.ok(valid(packet('s','x')))
  assert.ok(valid({sessionId:'s',watch:true}))
  assert.equal(valid({sessionId:'s',watch:true,views:[]}),false)
  for(const data of [{},{views:[]},{sessionId:'s',id:'',views:[]},{...packet('s','x'),views:[{view:'x',state:null}]}]) assert.equal(valid(data),false)
  assert.ok(size('字'.repeat(limit/2))>limit)
})
const make = (row,index=0)=>({row,index,show(value){this.preview=value},visible(){return !this.hidden},fail(value){this.warning=value}})
test('combine changes within one answer, omit hidden, revoked and unrelated answers',()=>{
  const s=selection(), a=make(1), b=make(1,1), c=make(2)
  s.change(a,'{"x":1}','A')
  s.change(b,'{"x":2}','B')
  const both = s.freeze()
  assert.deepEqual(both.map(x=>x.data.state.x),[1,2])
  b.hidden=true
  assert.equal(s.freeze().length,1)
  s.change(a,null)
  assert.equal(s.freeze().length,0)
  s.change(c,'{"x":3}','C')
  b.hidden=false
  assert.equal(s.freeze().length,1)
  assert.equal(b.preview,null)
  s.clear(c)
  assert.equal(s.freeze().length,0)
})
test('a late revocation from an older answer cannot erase the current answer',()=>{
  const s=selection(), old=make(1), a=make(2), b=make(2,1)
  s.change(old,'{"n":1}','旧选择')
  s.change(a,'{"n":3}','人数')
  s.change(b,'{"n":5}','份数')
  assert.equal(old.preview,null)
  s.change(old,null)
  assert.deepEqual(s.freeze().map(x=>x.data.state.n),[3,5])
  s.change(a,null)
  assert.deepEqual(s.freeze().map(x=>x.data.state.n),[5])
})
test('a hidden selection skipped at send time cannot resurface on the next send',()=>{
  const s=selection(), a=make(1), b=make(1,1)
  s.change(a,'{"n":3}','人数')
  s.change(b,'{"n":5}','份数')
  b.hidden=true
  const first=s.freeze()
  assert.deepEqual(first.map(x=>x.data.state.n),[3])
  b.hidden=false
  s.consume(first)
  assert.equal(b.preview,null)
  assert.deepEqual(s.freeze(),[])
  s.change(b,'{"n":6}','份数')
  assert.deepEqual(s.freeze().map(x=>x.data.state.n),[6])
})
test('updates from a hidden view invalidate its old value without switching answers',()=>{
  const s=selection(), a=make(1), b=make(2)
  s.change(a,'{"n":3}','人数')
  a.hidden=true
  s.change(a,null)
  a.hidden=false
  assert.deepEqual(s.freeze(),[])
  s.change(b,'{"n":5}','份数')
  a.hidden=true
  s.change(a,'{"n":4}','人数')
  a.hidden=false
  assert.deepEqual(s.freeze().map(x=>x.data.state.n),[5])
})
function store(value) {
  const listeners = new Set()
  return {getSnapshot:()=>value,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},update(next){value=next;listeners.forEach(fn=>fn())}}
}
function testConnection(t) {
  const input=store({phase:'idle'}), session=store({pendingSubmissions:[]})
  const binding={session}
  const sent=[]
  const first=Promise.withResolvers()
  let attempts=0
  globalThis.window=new EventTarget()
  t.mock.method(globalThis,'fetch',async (_, {body})=>{
    const packet=JSON.parse(body)
    if (packet.watch && ++attempts === 1) return first.promise
    if (!packet.watch) sent.push([packet.id, packet.views.map(v=>v.state)])
    return Response.json({accepted:true})
  })
  const connection=connect({
    sessions:{list:store({ids:['s']}),retainInfo:()=>store({retainedBy:{mainView:1}}),binding:()=>binding},
    conversation:{input:{for:()=>({state:input})}}
  })
  t.after(()=>{connection.dispose(); delete globalThis.window})
  function submit(requestId) {
    session.update({pendingSubmissions:[{requestId}]})
    input.update({phase:'idle'})
  }
  return {watcher:connection.watch('s'), first, sent, submit, start:()=>input.update({phase:'sending'})}
}
test('a failed handshake drops all local choices before reconnection',async t=>{
  const {watcher, first, sent, start, submit}=testConnection(t)
  const a=make(1), b=make(1,1)
  watcher.change(a,'{"people":1}','人数')
  watcher.change(b,'{"copies":2}','份数')
  first.reject(Error('offline'))
  await new Promise(setImmediate)
  assert.equal(a.preview,null)
  assert.equal(b.preview,null)
  assert.match(a.warning,/仅在本地/)
  assert.match(b.warning,/仅在本地/)
  start()
  submit('offline')
  watcher.change(b,'{"copies":3}','份数')
  await new Promise(setImmediate)
  assert.equal(b.warning,'')
  start()
  submit('online')
  assert.deepEqual(sent,[['online',[{copies:3}]]])
})
test('a failed handshake invalidates its frozen selection even if a new handshake succeeds',async t=>{
  const {watcher, first, sent, start, submit}=testConnection(t)
  const card=make(1)
  watcher.change(card,'{"n":1}','人数')
  start()
  first.resolve(Response.json({accepted:false}))
  await new Promise(setImmediate)
  watcher.change(card,'{"n":2}','人数')
  await new Promise(setImmediate)
  submit('old')
  start()
  submit('new')
  assert.deepEqual(sent,[['new',[{n:2}]]])
})
test('a later edit while a send is in flight cannot overwrite the frozen value or be consumed early',()=>{
  const state = selection(), card = make(1)
  const input = store({phase:'idle'}), session = store({pendingSubmissions:[{requestId:'old'}]})
  const sent=[]
  const stop=observeSends(input,session,()=>state.freeze(),(id,frozen)=>{
    sent.push([id,frozen.map(x=>x.data.state.n)])
    state.consume(frozen)
  })
  state.change(card,'{"n":4}','人数')
  input.update({phase:'sending'})
  state.change(card,'{"n":8}','人数')
  session.update({pendingSubmissions:[{requestId:'old'},{requestId:'a'}]})
  for(const requestId of ['b','c']) {
    input.update({phase:'idle'})
    input.update({phase:'sending'})
    session.update({pendingSubmissions:[{requestId}]})
  }
  stop()
  assert.deepEqual(sent,[['a',[4]],['b',[8]],['c',[]]])
})

test('Live port recheck can only remove the frozen value; a replacement stays for the next request',async t=>{
  const {watcher,first,sent,start,submit}=testConnection(t)
  const card=make(1), sibling=make(1,1), pending=Promise.withResolvers()
  card.recheck=()=>pending.promise
  watcher.change(card,'{"amount":0}','用量')
  watcher.change(sibling,'{"legacy":123}','其他')
  first.resolve(Response.json({accepted:true}))
  await new Promise(setImmediate)
  start()
  submit('old')
  watcher.change(card,'{"amount":10}','用量')
  pending.resolve(true)
  await new Promise(setImmediate)
  assert.deepEqual(sent,[['old',[{legacy:123}]]])
  start()
  submit('new')
  await new Promise(setImmediate)
  assert.deepEqual(sent.at(-1),['new',[{amount:10}]])
  for (const reason of ['unconfirmed','hidden','unavailable']) {
    card.recheck=async()=>{
      if (reason==='hidden') card.hidden=true
      if (reason==='unavailable') throw Error('gone')
      return reason!=='unconfirmed'
    }
    watcher.change(card,'{"amount":0}','用量')
    start()
    submit(reason)
    await new Promise(setImmediate)
    assert.deepEqual(sent.at(-1),[reason,[]])
    card.hidden=false
    assert.equal(watcher.state.freeze().length,0)
  }
})

test('8192 bytes inclusive on the entire packet. Reject the next byte without carrying it forward',async t=>{
  const {watcher,first,sent,start,submit}=testConnection(t)
  const card=make(1)
  first.resolve(Response.json({accepted:true}))
  for (const [id,n] of [['one',8192],['two',8193]]) {
    const base={sessionId:'s',id,views:[{view:'数据 · 1',state:{v:''}}]}
    const v='a'.repeat(n-size(JSON.stringify(base)))
    watcher.change(card,JSON.stringify({v}),'数据')
    start()
    submit(id)
    await new Promise(setImmediate)
  }
  assert.equal(sent.length,1)
  assert.equal(sent[0][0],'one')
  assert.match(card.warning,/8 KB/)
  assert.deepEqual(watcher.state.freeze(),[])
})
