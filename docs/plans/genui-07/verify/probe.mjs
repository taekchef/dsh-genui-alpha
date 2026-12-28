// Offline checks of the design kit. Never execute the model examples.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { mdxFromMarkdown } from 'mdast-util-mdx'
import { mdxjs } from 'micromark-extension-mdxjs'
import { Parser } from 'acorn'
import jsx from 'acorn-jsx'
import { generate } from 'astring'
import { h } from 'preact'
import { newQuickJSWASMModuleFromVariant, newVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-wasmfile-release-sync'

const require=createRequire(import.meta.url)
const file=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8')
const cat=JSON.parse(file('catalog.v1.json'))
const tags=new Map(cat.tags.map(t=>[t.name,t]))
assert.equal(tags.size,33)
for(const [group,count] of Object.entries({general:22,plot:3,scene:8})){
  assert.equal(cat.tags.filter(t=>t.family===group).length,count)
}
for(const tag of cat.tags){
  for(const name of Object.keys(tag.defaults)) assert.ok(name in tag.props)
  for(const name of ['innerHTML','style','srcdoc','ref','dangerouslySetInnerHTML'])assert(!Object.hasOwn(tag.props,name))
}
assert.equal(h('span',{key:'a'}).key,'a')
const P=Parser.extend(jsx({allowNamespaces:false}))
const options={ecmaVersion:2022,sourceType:'module'}
const visit=(o,f)=>{if(o&&typeof o==='object'){if(o.type)f(o);for(const v of Object.values(o))visit(v,f)}}
let count=0
for(const name of ['example.md','model-guide.md']){
  const source=file(name)
  const blocks=fromMarkdown(source).children.filter(c=>c.type==='code'&&c.lang==='dsh-live')
  assert.equal(blocks.length,1)
  const block=blocks[0]
  assert.equal(block.meta,'v1')
  const match=block.value.match(/^@js\n([\s\S]*?)\n@end\n([\s\S]+)$/)
  assert(match)
  const script=P.parse(match[1],options)
  const locals=new Set(script.body.filter(n=>n.type==='FunctionDeclaration').map(n=>n.id.name))
  const doc=fromMarkdown(match[2],{extensions:[mdxjs({acornOptions:options,addResult:true})],mdastExtensions:[mdxFromMarkdown()]})
  let expressions=0,uses=0
  const check=(tag,props)=>{
    if(locals.has(tag))return
    const spec=tags.get(tag)
    assert(spec,tag)
    for(const key of props)assert(key in spec.props||key in cat.common,tag+'.'+key)
    for(const [key,definition] of Object.entries(spec.props))if(definition.endsWith('!'))assert(props.includes(key),tag+'.'+key)
    uses++
  }
  visit([doc,script],n=>{
    if(n.type==='mdxjsEsm')throw Error('ESM')
    if(n.type==='mdxTextExpression'||n.type==='mdxFlowExpression'){assert(n.data?.estree);expressions++}
    if(n.type==='mdxJsxFlowElement'||n.type==='mdxJsxTextElement')check(n.name,n.attributes.map(a=>a.name))
    if(n.type==='JSXOpeningElement')check(n.name.name,n.attributes.map(a=>a.name.name))
  })
  assert(expressions>0&&uses>0)
  console.log(name,'Acorn + MDX OK. Built-in uses',uses,'text/flow expressions',expressions)
  count++
}
const guide=file('model-guide.md').split('\n---\n')[1].trim()
assert(guide.length<=1800)
console.log('Catalog OK. Excerpts',count,'guide UTF-16',guide.length)
const wasm=fs.readFileSync(require.resolve('@jitl/quickjs-wasmfile-release-sync/wasm'))
const mod=await newQuickJSWASMModuleFromVariant(newVariant(variant,{wasmBinary:wasm.buffer.slice(wasm.byteOffset,wasm.byteOffset+wasm.byteLength)}))
const rt=mod.newRuntime()
rt.setMemoryLimit(16*1024*1024)
rt.setMaxStackSize(384*1024)
let deadline=performance.now()+2000
rt.setInterruptHandler(()=>performance.now()>deadline)
const ctx=rt.newContext()
const get=src=>{ const h=ctx.unwrapResult(ctx.evalCode(src));try{return ctx.dump(h)}finally{if(h.alive)h.dispose()} }
try {
  const program=generate(P.parse('const capacity = n => Math.ceil(240 * (100 + n) / 100)\ncapacity(8)',options))
  assert.equal(get(program),260)
  assert.deepEqual(get('[typeof document,typeof fetch,typeof postMessage,typeof localStorage]'),Array(4).fill('undefined'))
  get('globalThis.answer=0;Promise.resolve(10).then(x=>{answer=x}); void 0')
  rt.executePendingJobs(16).unwrap()
  assert.equal(get('answer'),10)
  deadline=performance.now()+10
  const cut=ctx.evalCode('for (;;) {}')
  try {assert(cut.error);assert.match(ctx.dump(cut.error).message,/interrupt/i)} finally{cut.dispose()}
  console.log('QuickJS OK. WASM bytes',wasm.length,'expression, globals, Promise jobs, interruption')
}finally{ctx.dispose();rt.dispose()}
const testcases=JSON.parse(file('acceptance.json')).cases
assert.equal(new Set(testcases.map(t=>t.id)).size,36)
assert.equal(testcases.length,36)
assert.equal(new Set(testcases.flatMap(t=>t.responsibilities)).size,12)
for(const t of testcases){
  assert(t.operation&&t.expectation&&t.status==='planned')
  assert(t.responsibilities.every(x=>x>=1&&x<=12))
  assert(/^M[0-6]$/.test(t.stage))
}
const tokens=JSON.parse(file('tokens.v1.json'))
assert.deepEqual(tokens.space,cat.tokens.space)
assert.deepEqual(tokens.radius,cat.tokens.radius)
const lum=c=>c.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
  .map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4)
  .reduce((p,x,i)=>p+x*[0.2126,0.7152,0.0722][i],0.05)
let pairs=0
function contrast(fg,bg,level) {
  const a=lum(fg),b=lum(bg)
  assert(Math.max(a,b)/Math.min(a,b)>=level,fg+' on '+bg)
  pairs++
}
for(const palette of [tokens.light,tokens.dark]){
  const accents=Object.values(palette.accent)
  for(const bg of [palette.surface,palette.subtle,palette.selected]){
    for(const fg of [palette.body,palette.muted,palette.danger,...accents])contrast(fg,bg,4.5)
    for(const fg of [palette.focus,palette.outline,...palette.series])contrast(fg,bg,3)
  }
  for(const color of accents)contrast(palette.onAccent,color,4.5)
}
console.log('Coverage',testcases.length,'planned cases; static palette pairs checked',pairs)
