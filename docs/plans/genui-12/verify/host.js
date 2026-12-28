// Only a test host. One QuickJS worker per run. Receipts, DSH APIs and arbitrary messages are absent.
import {mount} from './view.js'
const mode=location.search.slice(1)
const state=window.report={mode,painted:[],keys:[],actions:[],errors:[],sizes:[]}
const worker=new Worker('/worker.mjs',{type:'module'})
const root=document.body.appendChild(document.createElement('div'))
const fail=m=>state.errors.push(String(m))
addEventListener('keydown',e=>{
 // Mirror the region check only, no other DSH listeners or shortcuts.
 const target=e.composedPath().find(el=>el instanceof Element)
 state.keys.push({element:target?.tagName,input:!!target?.closest('input,textarea,select')})
},true)
function validate(tree){
 // Shape and size checks for this one laboratory fixture only.
 if(!Array.isArray(tree)||tree[0]?.tag!=='Slider'||tree.length>3)throw Error('root')
 let left=48
 function check(n){
  if(--left<0)throw Error('nodes')
  if(typeof n==='number'&&Number.isFinite(n)||typeof n==='string'&&n.length<128)return
  if(!n||!Array.isArray(n.k)||!n.p||!['Slider','Value','Text','Row','Theme','Table','paragraph','strong'].includes(n.tag))throw Error('type')
  if(n.tag==='Slider'&&(!Number.isInteger(n.p.value)||n.p.value<0||n.p.value>20||n.p.label!=='备用比例'))throw Error('slider')
  if(n.tag==='Table'){
   if(n.p.columns.join('/')!=='每包/包数/合计/富余'||n.p.data.length!==3)throw Error('data')
   for(const r of n.p.data)for(const k of n.p.columns)if(!Number.isFinite(r[k]))throw Error('number')
  }
  n.k.forEach(check)
 }
 tree.forEach(check)
}
let held,waiting=false,draw,ready,logic,started=false
function start(){
 if(ready&&logic&&!started){started=true;worker.postMessage({type:'source',checkpoint:'first'})}
}
function fromView(m){
 if(m.type==='painted'){
   state.painted.push(m)
   worker.postMessage({type:'ack',rev:m.rev})
 }else if(m.type==='action'){
   state.actions.push(m)
   worker.postMessage(m)
 }else if(m.type==='attached'){ready=true;start()}
}
worker.onerror=e=>fail(e.message)
worker.onmessage=({data:m})=>{
 try{
  if(m.type==='ready'){state.native=m.native;state.inside=m.inside;logic=true;start()}
  if(m.type==='failed')fail(m.message)
  if(m.type==='frame'){
   validate(m.tree)
   state.sizes.push(new TextEncoder().encode(JSON.stringify(m)).length)
   if(waiting){held=m;waiting=false;state.held=m.rev}
   else draw(m)
  }
  if(m.type==='interrupted'){state.interrupt=m.interrupted;worker.terminate()}
 }catch(err){fail(err.message)}
}
window.holdOld=()=>{waiting=true;worker.postMessage({type:'repeatFrame'})}
window.finishSource=()=>{
 worker.postMessage({type:'source',checkpoint:'closed'})
 draw(held);held=null
}
window.cut=()=>worker.postMessage({type:'interrupt'})
if(mode==='frame'){
 const f=document.createElement('iframe')
 f.title='采购'
 f.sandbox='allow-scripts'
 const {port1,port2}=new MessageChannel()
 port1.onmessage=e=>fromView(e.data)
 draw=m=>port1.postMessage(m)
 f.addEventListener('load',()=>f.contentWindow.postMessage('connect','*',[port2]),{once:true})
 f.srcdoc=FRAME_HTML
 root.appendChild(f)
}else{
 const shadow=root.attachShadow({mode})
 const target=shadow.appendChild(document.createElement('div'))
 draw=mount(target,fromView);ready=true;start()
}
fetch('/engine.wasm').then(r=>r.arrayBuffer()).then(bytes=>worker.postMessage({type:'boot',bytes},[bytes])).catch(fail)
