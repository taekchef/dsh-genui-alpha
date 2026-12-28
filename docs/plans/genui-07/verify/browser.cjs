// Optional, entirely local. Playwright routes fulfil the test origin in memory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {gzipSync}=require('node:zlib')
const {chromium}=require('playwright')
const build=require(require.resolve('esbuild',{paths:[process.argv[2]||process.cwd()]})).buildSync
function bundle(source,context='worker'){
  const b=build({metafile:true,conditions:[context],stdin:{contents:source,resolveDir:__dirname},bundle:true,write:false,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'none'})
  if(context==='worker')assert(!Object.keys(b.metafile.inputs).some(s=>s.endsWith('decode-named-character-reference/index.dom.js')))
  return b.outputFiles[0].contents
}
const worker=bundle(`
import {newQuickJSWASMModuleFromVariant,newVariant} from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'
import {fromMarkdown} from 'mdast-util-from-markdown'
import {mdxjs} from 'micromark-extension-mdxjs'
import {mdxFromMarkdown} from 'mdast-util-mdx'
import {generate} from 'astring'
import {parse} from 'acorn'
onmessage=async e=>{
 try {
  const md=fromMarkdown('结果 {n}',{extensions:[mdxjs()],mdastExtensions:[mdxFromMarkdown()]})
  const code=generate(parse('let n=21; n*2',{ecmaVersion:2022}))
  const mod=await newQuickJSWASMModuleFromVariant(newVariant(variant,{wasmBinary:e.data}))
  const rt=mod.newRuntime()
  rt.setMemoryLimit(16*1024*1024)
  rt.setMaxStackSize(384*1024)
  let end=performance.now()+1500
  rt.setInterruptHandler(()=>performance.now()>end)
  const ctx=rt.newContext()
  const value=ctx.unwrapResult(ctx.evalCode(code))
  const n=ctx.dump(value)
  value.dispose()
  end=performance.now()+15
  const stop=ctx.evalCode('for (;;) {}')
  const msg=ctx.dump(stop.error).message
  stop.dispose()
  ctx.dispose()
  rt.dispose()
  postMessage({n,msg,inline:md.children[0].children[1].type})
 } catch(e){postMessage({error:e.message})}
}
`)
const bytes=fs.readFileSync(require.resolve('@jitl/quickjs-wasmfile-release-sync/wasm'))
const renderer=bundle(`import {h,render} from 'preact'
const root=document.body.appendChild(document.createElement('main'));render(h('p',null,'render-ready'),root)
parent.postMessage(root.textContent,'*')`,'browser')
console.log('bytes raw/gzip worker',worker.length,gzipSync(worker).length,'wasm',bytes.length,gzipSync(bytes).length,'renderer',renderer.length,gzipSync(renderer).length)
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})})
 try{
  console.log('Chromium',browser.version())
  const page=await browser.newPage()
  const ran=[],errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error') console.log('browser',msg.text().slice(0,160))})
  await page.route('**/*',r=>{
   const {origin,pathname:p}=new URL(r.request().url())
   assert.equal(origin,'https://genui.test')
   ran.push(p)
   if(p==='/worker.js')return r.fulfill({contentType:'text/javascript',body:Buffer.from(worker),headers:{'content-security-policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'none'"}})
   if(p==='/q.wasm')return r.fulfill({contentType:'application/wasm',body:bytes})
   if(p==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>',headers:{'content-security-policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self'; frame-src 'self' about:"}})
   return r.abort()
  })
  await page.goto('https://genui.test/')
  const result=await page.evaluate(async js=>{
    const wasm=await (await fetch('/q.wasm')).arrayBuffer()
    const w=new Worker('/worker.js',{type:'module'})
    const frame=document.createElement('iframe')
    frame.sandbox='allow-scripts'
    const r=await Promise.race([Promise.all([
      new Promise((resolve,reject)=>{w.onmessage=e=>resolve(e.data);w.onerror=e=>reject(Error(e.message||'worker'));w.postMessage(wasm,[wasm])}),
      new Promise(resolve=>{
        addEventListener('message',e=>{if(e.origin==='null'&&e.source===frame.contentWindow)resolve(e.data)})
        frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'"><body><script type="module">'+js.replaceAll('</script','<\\/script')+'<\/script>'
        document.body.append(frame)
      })
    ]),new Promise((_,rej)=>setTimeout(()=>rej(Error('timeout')),6500))])
    w.terminate()
    return r
  },Buffer.from(renderer).toString())
  console.log(result,'local routes',ran)
  assert.equal(result[0].n,42)
  assert.equal(result[0].inline,'mdxTextExpression')
  assert.match(result[0].msg,/interrupt/i)
  assert.equal(result[1],'render-ready')
  assert.deepEqual(errors,[])
  assert.deepEqual(ran.sort(),['/','/q.wasm','/worker.js'])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
