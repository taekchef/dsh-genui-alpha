import { test } from 'node:test'
import assert from 'node:assert/strict'
import { placements } from '../src/client/placements.js'

// The compiler and host validate the public key before this relay sees it.
const source=(group='路线',key='西门')=>({
  id:'n1',events:[],p:{drag:key,dropGroup:group},transferKey:key
})
const target=(group='路线')=>({id:'n1',events:['onDrop'],p:{dropGroup:group}})
function view(row,node){
  const slot={row,nodes:new Map([[node.id,node]]),frame:{hasField:false},offers:[],ready:true}
  const api=placements(()=>slot.row,()=>slot.ready?slot:null,offer=>slot.offers.push(offer))
  api.sync()
  return Object.assign(slot,api)
}

test('offers contain only a group and a single-use ticket for explicitly paired views in the current row',()=>{
  const row={},a=view(row,source()),b=view(row,target()),c=view(row,target())
  const unrelated=[view({},target()),view(row,target('座位')),view(row,target(''))]
  a.pick('n1')
  const [offer]=b.offers
  const {ticket}=offer
  assert.deepEqual(offer,{group:'路线',ticket})
  assert(Number.isSafeInteger(ticket))
  for(const other of unrelated){
    assert.deepEqual(other.offers,[])
    assert.equal(other.take('n1',ticket),null)
  }
  assert.equal(a.take('n1',ticket),null)
  assert.deepEqual(b.take('n1',ticket),{group:'路线',key:'西门'})
  assert.equal(b.take('n1',ticket),null)
  assert.equal(c.take('n1',ticket),null)
  assert.equal(c.offers.at(-1),null)
  assert.equal(a.offers.at(-1),null)
})

test('no inferred links, dynamic keys, fields, provisional views or hidden controls',()=>{
  const row={},a=view(row,source()),b=view(row,target())
  for(const node of [source(''),source(' '),source('a'.repeat(33)),source('路线',0),
    {...source(),transferKey:undefined},{...source(),transferKey:'别的键'}]){
    a.nodes.set('n1',node)
    a.pick('n1')
  }
  a.nodes.set('n1',source())
  for(const slot of [a,b]){
    slot.ready=false
    a.pick('n1')
    slot.ready=true
    slot.frame.hasField=true
    a.pick('n1')
    slot.frame.hasField=false
    slot.nodes.get('n1').p.disabled=true
    a.pick('n1')
    slot.nodes.get('n1').p.disabled=false
  }
  b.nodes.get('n1').events=[]
  a.pick('n1')
  assert.deepEqual(b.offers,[])
})

test('a queued drop cannot change its source, acquire a new target or survive revocation at either end',()=>{
  for(const change of [
    v=>v.pick(null),v=>v.clear(),v=>v.sync(['n1']),v=>{v.ready=false},
    v=>{v.frame.hasField=true},v=>{v.nodes.delete('n1')},v=>{v.row={}},
    v=>{v.nodes.get('n1').p.disabled=true},v=>{v.nodes.get('n1').p.dropGroup='其他'}
  ])for(const index of [0,1]){
    const row={},a=view(row,source()),b=view(row,target())
    a.pick('n1')
    const {ticket}=b.offers[0]
    change([a,b][index])
    assert.equal(b.take('n1',ticket),null)
  }
  const row={},a=view(row,source()),b=view(row,target())
  a.pick('n1')
  a.nodes.set('n1',source('路线','东门'))
  assert.equal(b.take('n1',b.offers[0].ticket),null)
  a.pick('n1')
  b.nodes.set('n2',{...target(),id:'n2'})
  assert.equal(b.take('n2',b.offers.at(-1).ticket),null)
})

test('late clicks from another selection never take its replacement, and outside clicks cancel',()=>{
  const row={ownerDocument:new EventTarget()},a=view(row,source()),b=view(row,target())
  a.nodes.set('n2',{...source('路线','北门'),id:'n2'})
  a.pick('n1')
  const {ticket}=b.offers[0]
  a.pick('n2')
  assert.equal(b.take('n1',ticket),null)
  assert.deepEqual(b.take('n1',b.offers.at(-1).ticket),{group:'路线',key:'北门'})
  a.pick('n1')
  const next=b.offers.at(-1)
  row.ownerDocument.dispatchEvent(new Event('pointerdown'))
  assert.equal(b.take('n1',next.ticket),null)
})
