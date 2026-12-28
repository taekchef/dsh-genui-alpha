// Fixed experiment. SOURCE is the single reviewed purchase example compiled into this worker.
// There is no external program input, generic language implementation or sharing facility.
import {newQuickJSWASMModuleFromVariant,newVariant} from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import {fromMarkdown} from 'mdast-util-from-markdown'
import {mdxjs} from 'micromark-extension-mdxjs'
import {mdxFromMarkdown} from 'mdast-util-mdx'
import {Parser} from 'acorn'
import jsx from 'acorn-jsx'
import {generate,GENERATOR} from 'astring'

const parser=Parser.extend(jsx({allowNamespaces:false}))
const known=new Set(['Slider','Value','Text','Row','Theme','Table','Order'])
const gen={...GENERATOR,JSXElement(n,s){
 const tag=n.openingElement.name.name
 if(!known.has(tag))throw Error('unexpected component')
 s.write('h('+(tag==='Order'?tag:JSON.stringify(tag))+',{')
 for(const a of n.openingElement.attributes){
   s.write(JSON.stringify(a.name.name)+':')
   const v=a.value
   if(!v)s.write('true')
   else{const expr=v.expression??v;this[expr.type](expr,s)}
   s.write(',')
 }
 s.write('}')
 for(const item of n.children){
   if(item.type==='JSXText'){
    if(!item.value.trim())continue
    s.write(','+JSON.stringify(item.value))
   }else{
    const child=item.expression??item
    s.write(',');this[child.type](child,s)
   }
 }
 s.write(')')
}}
function compile(checkpoint){
 const end=SOURCE.indexOf('/>\n\n')+4
 if(end<=3||!['first','closed'].includes(checkpoint))throw Error('fixture')
 const src=checkpoint==='first'?SOURCE.slice(0,end):SOURCE
 const [logic,body]=src.slice(4).split('\n@end\n')
 const doc=fromMarkdown(body,{extensions:[mdxjs()],mdastExtensions:[mdxFromMarkdown()]})
 function emit(n){
   const kids=()=>n.children.map(emit).join(',')
   switch(n.type){
    case 'mdxJsxFlowElement':return '('+body.slice(n.position.start.offset,n.position.end.offset)+')'
    case 'text':return JSON.stringify(n.value)
    case 'mdxTextExpression':return '('+n.value+')'
    case 'root':return '['+kids()+']'
    case 'paragraph':case 'strong':return 'h('+JSON.stringify(n.type)+',{},'+kids()+')'
    default:throw Error(n.type)
   }
 }
 const program='view = function(){ "use strict";\n'+logic+'\nreturn '+emit(doc)+'; }'
 return generate(parser.parse(program,{ecmaVersion:2022}),{generator:gen})
}
// Only the guest holds the business state, callbacks and local function.
// A single stable useState site and one inspection relation suffice for this exact fixture.
const guest=`
let view,slot,pinned=null,sliderAction
function useState(initial){
 if(slot===undefined)slot=initial
 return [slot,x=>{slot=x}]
}
function useInspect(rows,key,{fallback}){
 return {display:rows.find(r=>r[key]===(pinned??fallback))}
}
function h(tag,p,...k){
 if(typeof tag==='function')return tag(p)
 if(tag==='Slider'){sliderAction=p.onChange;delete p.onChange;delete p.share}
 if(tag==='Table')delete p.inspect
 return {tag,p,k}
}
function frame(){return JSON.stringify(view())}
`
let rt,ctx,deadline,rev=0,seq=0,version=0,inFlight=false,pending=false
function run(code){
 const val=ctx.unwrapResult(ctx.evalCode(code))
 try{return ctx.dump(val)}finally{if(val.alive)val.dispose()}
}
function paint(){
 if(inFlight){pending=true;return}
 pending=false;inFlight=true
 const tree=JSON.parse(run('frame()'))
 postMessage({type:'frame',rev:++rev,through:seq,source:version,tree})
}
async function start(bytes){
 const mod=await newQuickJSWASMModuleFromVariant(newVariant(variant,{wasmBinary:bytes}))
 rt=mod.newRuntime();rt.setMemoryLimit(16*1024*1024);rt.setMaxStackSize(384*1024)
 deadline=performance.now()+200
 rt.setInterruptHandler(()=>performance.now()>deadline)
 ctx=rt.newContext()
 run(guest)
 const native=[typeof document,typeof fetch,typeof indexedDB,typeof postMessage,typeof WebSocket]
 const inside=run('[typeof document,typeof fetch,typeof indexedDB,typeof postMessage,typeof WebSocket]')
 postMessage({type:'ready',native,inside})
}
onmessage=async({data:m})=>{
 try{
  if(m.type==='boot')return await start(m.bytes)
  if(m.type==='interrupt'){
   deadline=performance.now()+12
   const result=ctx.evalCode('for(;;){}')
   const interrupted=!!result.error&&/interrupt/i.test(ctx.dump(result.error).message)
   result.dispose();ctx.dispose();rt.dispose()
   postMessage({type:'interrupted',interrupted});return
  }
  if(m.type==='source'){
   const code=compile(m.checkpoint)
   deadline=performance.now()+200
   run(code+'; void 0')
   version++;paint();return
  }
  deadline=performance.now()+50
  if(m.type==='repeatFrame'){paint();return}
  if(m.type==='ack'){
   if(m.rev!==rev||!inFlight)throw Error('ack')
   inFlight=false
   if(pending)paint()
   return
  }
  if(m.type==='action'&&m.seq===seq+1){
   if(m.target==='slider'&&Number.isInteger(m.value)&&m.value>=0&&m.value<=20)run('sliderAction('+m.value+')')
   else if(m.target==='row'&&[20,25,50].includes(m.value))run('pinned='+m.value)
   else throw Error('unknown fixture action')
   seq++;paint();return
  }
  throw Error('unknown event')
 }catch(error){postMessage({type:'failed',message:String(error.message||error).slice(0,280)})}
}
