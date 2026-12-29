import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

// Drive the real parent protocol with the two remote clocks under test control.
// No VM or iframe code is needed to reproduce a delayed receipt.
async function session(t) {
  const boot=Promise.withResolvers(), mounted=Promise.withResolvers()
  const sent=[], drawn=[], errors=[]
  let app, worker, port, attach
  t.after(()=>app?.dispose())
  const resource={bytes:1,hash:createHash('sha256').update('x').digest('base64')}
  const globals={
    __LIVE_MANIFEST__:{id:'test',files:{'renderer.js':resource,'qjs.wasm':resource}},
    window:{addEventListener(_,handler){attach=handler},removeEventListener(){}},
    document:{createElement:()=>({style:{},contentWindow:{postMessage(){}},remove(){}})},
    Worker:class {
      constructor(){worker=this}
      postMessage(message){sent.push(message);if(message.type==='boot')boot.resolve()}
      terminate(){}
    },
    MessageChannel:class {
      constructor(){this.port1=port={postMessage:m=>drawn.push(m),close(){}}}
    },
    getComputedStyle:()=>({getPropertyValue:()=>''}),
    matchMedia:()=>({matches:false})
  }
  for (const [name,value] of Object.entries(globals)) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>descriptor ? Object.defineProperty(globalThis,name,descriptor) : delete globalThis[name])
  }
  t.mock.method(globalThis,'fetch',async url=>new Response('x',{headers:{
    'content-type':url.endsWith('wasm')?'application/wasm':'text/javascript'
  }}))
  const {liveSession}=await import('../src/client/live.js')
  t.mock.timers.enable({apis:['setTimeout']})
  app=liveSession({append:mounted.resolve,closest:()=>null},{
    fail:m=>errors.push(m),offer(){},revoke(){},painted(){},visible:()=>true
  })
  const head='<Press label="按钮" onPress={()=>{}}/>\n'
  app.update({body:head,phase:'open'})
  const [frame]=await Promise.all([mounted.promise,boot.promise])
  attach({origin:'null',source:frame.contentWindow,data:/data-channel="([^"]+)"/.exec(frame.srcdoc)[1]})
  const logic=data=>worker.onmessage({data})
  const view=data=>port.onmessage({data})
  const render=(frameRev,sourceRev=1)=>logic({type:'frame',frame:{
    frameRev,sourceRev,throughSeq:0,invalidated:[],hasField:false,
    tree:[{id:'n1',tag:'Press',p:{label:'按钮'},k:[],events:['onPress']}]
  }})
  const tick=ms=>t.mock.timers.tick(ms)
  return {app,head,frame,logic,view,render,sent,drawn,errors,tick}
}

test('a delayed first paint keeps only the latest source and never drops native events',async t=>{
  const {app,head,frame,logic,view,render,sent,drawn,errors,tick}=await session(t)
  assert.deepEqual(sent.map(m=>m.type),['boot','source'])
  logic({type:'ready'})
  tick(1750)
  render(1)
  logic({type:'idle'})
  tick(2700)
  assert.equal(drawn.length,0)
  view({type:'ready'})
  assert.deepEqual(drawn.map(m=>m.type),['theme','paint'])
  for(let i=1;i<=150;i++)app.update({body:head+'<Text/>\n'.repeat(i),phase:'open'})
  const body=head+'<Text/>\n'.repeat(150)+'完成'
  app.update({body,phase:'closed',settled:true})
  tick(3150)
  assert.deepEqual(errors,[])
  assert.equal(sent.length,2)
  view({type:'painted',frameRev:1,eligible:[],px:91})
  assert.equal(frame.style.height,'91px')
  assert.deepEqual(sent[3],{type:'source',sourceRev:2,phase:'closed',body})
  for(const seq of [1,2])view({type:'event',frameRev:1,event:{seq,kind:'onPress',target:'n1',value:null}})
  assert.deepEqual(sent.slice(4).map(m=>m.event.seq),[1,2])
  render(2,2)
  for(let i=0;i<3;i++)logic({type:'idle'})
  view({type:'painted',frameRev:2,eligible:[],px:115})
  tick(12000)
  assert.deepEqual(errors,[])
})

test('a responsive Worker cannot mask a stuck renderer',async t=>{
  const {logic,view,render,errors,tick}=await session(t)
  logic({type:'ready'})
  view({type:'ready'})
  render(1)
  logic({type:'idle'})
  tick(6001)
  assert.match(errors[0],/绘制超时/)
})

test('a Worker with no response still times out independently',async t=>{
  const {logic,view,errors,tick}=await session(t)
  logic({type:'ready'})
  view({type:'ready'})
  tick(2001)
  assert.match(errors[0],/响应超时/)
})
