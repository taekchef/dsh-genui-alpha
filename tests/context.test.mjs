import test from 'node:test'
import assert from 'node:assert/strict'
import { selection, observeSends } from '../src/client/connection.js'
import { mailbox } from '../src/plugin/mailbox.js'
import { valid, size, limit } from '../src/shared/protocol.js'

const packet = (sessionId, id, n=1) => ({sessionId, id, views:[{view:'用量',state:{n}}]})
const arm = (box, sessionId='a') => box.put({sessionId,watch:true})
const signal = new AbortController().signal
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
const make = (row,index=0)=>({row,index,show(value){this.preview=value},visible(){return !this.hidden}})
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
function store(value) {
  const listeners = new Set()
  return {getSnapshot:()=>value,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},update(next){value=next;listeners.forEach(fn=>fn())}}
}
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
