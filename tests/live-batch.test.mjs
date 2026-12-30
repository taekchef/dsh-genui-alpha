import {test} from 'node:test'
import assert from 'node:assert/strict'
import {batchLive} from '../src/plugin/live-batch.js'

const delta=(text,index=0)=>Object.freeze({type:'text-delta',index,text})
const start=delta('```genui v1\n')
const stop=delta('```\n')
const join=list=>list.map(x=>x.text).join('')
async function* source(list){ yield* list }

test('burst mode preserves text at every cut and leaves both sides of Live alone',async()=>{
  for(const open of ['```genui v1\n','~~~dsh-live v1\r\n']){
    const front=[delta('前'),delta('文\n')]
    const end=[delta(open.slice(0,3)+'\n'),delta('后'),delta('文')]
    for(let i=1;i<open.length;i++){
      const prefix=[...front,delta(open.slice(0,i)),delta(open.slice(i))]
      const body=Array.from('<Text>一起🌏</Text>\n',s=>delta(s))
      const input=[...prefix,...body,...end]
      const output=await Array.fromAsync(batchLive(source(input)))
      assert.equal(join(output),join(input))
      // A split CRLF can attach its LF to the first content group.
      const n=open[i-1]==='\r' ? prefix.length-1 : prefix.length
      assert.deepEqual(output.slice(0,n),prefix.slice(0,n))
      assert.deepEqual(output.slice(-3),end)
      assert.ok(output.length<input.length)
    }
  }
  const bare=[delta('```dsh-ui\n'),delta('<p>'),delta('hi'),delta('</p>'),stop]
  assert.deepEqual(await Array.fromAsync(batchLive(source(bare))),bare)
})

test('no batching across blocks, tools, usage, extra fields or a terminal event',async()=>{
  for(const edge of [
    {type:'block-end',index:0,block:{type:'text',text:'ok'}},
    {type:'reasoning-delta',index:1,text:'test'},
    {type:'tool-call-delta',index:1,id:'abc',name:'x',argumentsDelta:'{}'},
    {type:'usage',usage:{inputTokens:20}},
    {type:'finish',reason:'stop',replayState:{opaque:true}},
    {...delta('x'),annotation:1},delta('x',1)
  ]){
    const input=[start,delta('a'),delta('b'),Object.freeze(edge),delta('c')]
    const output=await Array.fromAsync(batchLive(source(input)))
    assert.deepEqual(output,[start,delta('ab'),edge,delta('c')])
    assert.equal(output[2],edge)
  }
})

test('a stalled provider cannot hide an available prefix or consume another read',async t=>{
  const gate=Promise.withResolvers()
  let closed=false
  t.after(gate.resolve)
  async function* paused(){
    try{ yield start; yield delta('a'); yield delta('b'); await gate.promise; yield delta('c') }
    finally{closed=true}
  }
  const stream=batchLive(paused())
  assert.equal((await stream.next()).value,start)
  assert.deepEqual((await stream.next()).value,delta('ab'))
  gate.resolve()
  assert.deepEqual((await stream.next()).value,delta('c'))
  assert.equal((await stream.next()).done,true)
  assert.equal(closed,true)
})

test('a provider error flushes pending text first and cancellation returns the upstream iterator',async()=>{
  const fault=Error('provider')
  async function* broken(){yield start;yield delta('ok');throw fault}
  const stream=batchLive(broken())
  assert.equal((await stream.next()).value,start)
  assert.deepEqual((await stream.next()).value,delta('ok'))
  await assert.rejects(stream.next(),e=>e===fault)
  let closed=false
  async function* open(){
    try{yield start;for(;;)yield delta('a'.repeat(1024))}
    finally{closed=true}
  }
  for await(const c of batchLive(open())) if(c!==start){assert.equal(c.text.length,2048);break}
  assert.equal(closed,true)
})
