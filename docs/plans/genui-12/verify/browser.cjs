// Run the controlled three-way comparison. Playwright routes serve all files from memory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {gzipSync}=require('node:zlib'),{createHash}=require('node:crypto')
const resolve=name=>require.resolve(name,{paths:[process.argv[2]||__dirname,__dirname]})
const {chromium}=require(resolve('playwright'))
const {buildSync}=require(resolve('esbuild'))
const read=x=>fs.readFileSync(path.join(__dirname,x),'utf8')
function bundle(contents,define={},worker=false){
 const r=buildSync({stdin:{contents,resolveDir:__dirname},bundle:true,write:false,platform:'browser',target:'es2022',minify:true,format:worker?'esm':'iife',conditions:[worker?'worker':'browser'],define,metafile:true,legalComments:'none'})
 if(worker)assert(!Object.keys(r.metafile.inputs).some(f=>f.endsWith('decode-named-character-reference/index.dom.js')))
 return r.outputFiles[0].text
}
const body=read('example.md').split('```dsh-live v1\n')[1].split('\n```')[0]
const worker=bundle(read('logic.js'),{SOURCE:JSON.stringify(body)},true)
const vm=fs.readFileSync(resolve('@jitl/quickjs-wasmfile-release-sync/wasm'))
const view=bundle(`import {mount} from './view.js'
 addEventListener('message',function connect(e){
   if(e.source!==parent||e.data!=='connect'||e.ports.length!==1)return
   removeEventListener('message',connect)
   const p=e.ports[0],paint=mount(document.body,m=>p.postMessage(m))
   p.onmessage=msg=>paint(msg.data);p.postMessage({type:'attached'})
 })`).replace(/<\/script/gi,'<\\/script')
const hash="'sha256-"+createHash('sha256').update(view).digest('base64')+"'"
const frame=`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hash}; base-uri 'none'; form-action 'none'"><body><script>${view}</script>`
const host=bundle(read('host.js'),{FRAME_HTML:JSON.stringify(frame)})
const html='<!doctype html><meta charset="utf-8"><body><script src="/host.js"></script>'
const assets={'/':['text/html',html,`default-src 'none'; script-src 'self' ${hash}; connect-src 'self'; worker-src 'self'; frame-src 'self' about:`],
 '/host.js':['text/javascript',host],'/engine.wasm':['application/wasm',vm],
 '/worker.mjs':['text/javascript',worker,"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'none'"]}
async function trial(b,mode){
 const p=await b.newPage(),errors=[],paths=[]
 try{
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message.slice(0,200))})
  p.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.error(e.text().slice(0,200))}})
  await p.route('**/*',route=>{
   const u=new URL(route.request().url()),a=assets[u.pathname]
   if(u.origin!=='https://runtime.test'||!a){errors.push('unexpected request');return route.abort()}
   paths.push(u.pathname)
   const [contentType,body,csp]=a
   return route.fulfill({contentType,body,headers:csp?{'content-security-policy':csp}:{}})
  })
  await p.goto('https://runtime.test/?'+mode)
  const wait=async test=>{
   await p.waitForFunction(test,null,{timeout:5000})
   assert.deepEqual(await p.evaluate(()=>report.errors),[])
  }
  await wait(()=>report.errors.length||report.painted.length===1)
  await p.evaluate(()=>holdOld())
  await wait(()=>report.errors.length||report.held===2)
  await p.keyboard.press('Home')
  await wait(()=>report.errors.length||report.actions.length===1)
  await p.evaluate(()=>finishSource())
  await wait(()=>report.errors.length||report.painted.length===3)
  await p.keyboard.press('Tab');await p.keyboard.press('Enter')
  await wait(()=>report.errors.length||report.painted.length===4)
  await p.evaluate(()=>cut())
  await wait(()=>report.errors.length||report.interrupt!==undefined)
  const r=await p.evaluate(()=>report)
  assert.deepEqual(r.painted.map(f=>[f.rev,f.source,f.through,f.model,f.value]),[[1,1,0,8,8],[2,1,0,8,0],[3,2,1,0,0],[4,2,2,0,0]])
  assert(r.painted.every(x=>x.same))
  assert(r.painted.slice(0,3).every(x=>x.focus))
  const last=r.painted[2]
  assert.equal(last.need,'240 份');assert.deepEqual(last.cells,['25','10','250','10'])
  assert.match(last.order,/10包.*25 份.*10 份/)
  assert.match(r.painted[3].order,/12包.*20 份.*0 份/)
  assert(r.interrupt)
  assert.deepEqual(r.inside,Array(5).fill('undefined'))
  assert.equal(r.native[1],'function')
  if(mode==='frame')assert.equal(r.keys.length,0)
  else {assert(r.keys.length);assert.equal(r.keys[0].input,mode==='open')}
  assert.deepEqual(paths.sort(),Object.keys(assets).sort())
  assert.deepEqual(errors,[])
  console.log(mode,'PASS',r.keys.map(k=>k.element),r.painted.map(f=>f.value))
  return r
 }catch(e){
   console.error('failed',mode,await p.evaluate(()=>JSON.stringify(window.report)?.slice(0,1200)))
   throw e
 }finally{await p.close()}
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),headless:true})
 try{
  const result={browser:b.version(),node:process.version,globalOrder:['document','fetch','indexedDB','postMessage','WebSocket'],
   gzipBytes:{fixedWorker:gzipSync(worker).length,wasm:gzipSync(vm).length,fixtureView:gzipSync(view).length},trials:[]}
  for(const mode of ['frame','open','closed'])result.trials.push(await trial(b,mode))
  console.log(result.browser,result.gzipBytes)
  fs.writeFileSync('browser-result.json',JSON.stringify(result,null,2)+'\n')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
