// This offline comparison builds only the included, hand-reviewed fixtures.
// The syntax fence is not a security sandbox. Never serve this as a compiler for untrusted messages.
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {fromMarkdown} from 'mdast-util-from-markdown'
import {mdxjs} from 'micromark-extension-mdxjs'
import {mdxFromMarkdown} from 'mdast-util-mdx'
import {Parser} from 'acorn'
import jsx from 'acorn-jsx'
import assert from 'node:assert/strict'
const req = createRequire(import.meta.url)
const build = req(process.env.LAB_ESBUILD||'esbuild')
const read=f=>fs.readFileSync(f,'utf8'), load=f=>JSON.parse(read(f))
fs.mkdirSync('tmp',{recursive:true})
fs.mkdirSync('out',{recursive:true})
const catalog=load("catalog.v1.json")
const extra=load('extensions.json')
const original=catalog.tags.map(x=>x.name)
assert.equal(original.length,33)
catalog.tags.push(...extra.tags)
for(const tag of catalog.tags)Object.assign(tag.props,extra.props[tag.name]||{})
const names = new Map(catalog.tags.map(t=>[t.name,t]))
const fixtures=load('answers/catalog.json')
const options={ecmaVersion:2022,sourceType:'module'}
const P=Parser.extend(jsx())
const json=JSON.stringify
const block=(n,t,ns)=>'h('+n+','+t+','+ns.join(',')+')'
function walk(ast,cb) {
  if(!ast||typeof ast!=='object')return
  if(ast.type)cb(ast)
  for(const val of Object.values(ast))walk(val,cb)
}
const out=fixtures.map((meta,i)=>{
 const raw=read('answers/'+meta.id+'.md').trim()
 const ast=fromMarkdown(raw), tags=new Set(), locals=new Set(), hooks=new Set()
 let logic='', compileCount=0
 function fold(node,src) {
   const children=()=>node.children.map(n=>fold(n,src))
   const pos=()=>src.slice(node.position.start.offset,node.position.end.offset)
   switch(node.type){
    case 'root': return block('Fragment','null',children())
    case 'paragraph': return block('Paragraph','null',children())
    case 'heading': tags.add('Heading');return block('Heading','{level:'+node.depth+'}',children())
    case 'strong': return block('Bold','null',children())
    case 'text': return json(node.value)
    case 'code': {
      assert.equal(++compileCount,1);assert.equal(node.lang,'dsh-live');assert.equal(node.meta,'v1')
      assert(pos().trimEnd().endsWith('```'))
      const [,script,body]=node.value.match(/^@js\n([\s\S]*?)\n@end\n([\s\S]+)$/)
      logic=script
      const parsed=P.parse(script,options)
      for (const n of parsed.body) if(n.type==='FunctionDeclaration')locals.add(n.id.name)
      const doc=fromMarkdown(body,{extensions:[mdxjs({acornOptions:options,addResult:true})],mdastExtensions:[mdxFromMarkdown()]})
      return block('Live','null',doc.children.map(n=>fold(n,body)))
    }
    case 'mdxJsxFlowElement':case 'mdxJsxTextElement':return '('+pos()+')'
    case 'mdxFlowExpression':return 'h(Paragraph,null,('+node.value+'))'
    case 'mdxTextExpression':return '('+node.value+')'
    default:throw Error('Unsupported '+node.type)
   }
 }
 const expr=fold(ast,raw), body='function Post'+i+'(){\n'+logic+'\nreturn '+expr+'\n}'
 walk(P.parse(body,options),n=>{
   if(n.type==='Identifier')assert(!['document','window','location','fetch','eval','Function','globalThis','XMLHttpRequest','navigator','postMessage','localStorage','sessionStorage'].includes(n.name))
   if(n.type==='CallExpression'&&n.callee.name?.startsWith('use')){assert(['useInspect','useState'].includes(n.callee.name));hooks.add(n.callee.name)}
   if(n.type!=='JSXOpeningElement')return
   const tag=n.name.name
   if(locals.has(tag))return
   assert(names.has(tag),'unknown tag '+tag);tags.add(tag)
   const item=names.get(tag),seen=new Set()
   for(const a of n.attributes) {
     assert(a.type==='JSXAttribute')
     const k=a.name.name
     assert(k==='key'||Object.hasOwn(item.props,k),tag+'.'+k)
     assert(!seen.has(k));seen.add(k)
   }
   for (const [k,v] of Object.entries(item.props)) if(v.endsWith('!'))assert(seen.has(k),tag+'.'+k)
 })
 Object.assign(meta,{raw,tags:[...tags],custom:[...locals],hooks:[...hooks]})
 console.log(meta.title,[...tags].join(' / ')||'Markdown')
 return body
})
const exported=[...new Set(fixtures.flatMap(x=>x.tags).concat(['asset','Bold','Live','Paragraph','Heading','useInspect']))].filter(x=>x!=='Fragment')
const result='import {h, Fragment} from "preact"\nimport {useState} from "preact/hooks"\nimport {'+exported.join(',')+'} from "../src/kit.jsx"\n'+out.join('\n')+'\nexport const posts=['+out.map((_,i)=>'Post'+i).join(',')+']\nexport const specs='+json(fixtures)
assert.equal(names.size,42)
for(const name of names.keys())assert(fixtures.some(f=>f.tags.includes(name)),'no example for '+name)
assert.deepEqual([...names.keys()].sort(),Object.keys(load('guide.json')).sort())
for(const s of fixtures)assert(s.tags.includes(s.initial),'initial not used in '+s.id)
fs.writeFileSync('tmp/articles.jsx',result+'\nexport const directory='+json(catalog.tags.map(o=>({...o,candidate:!original.includes(o.name)}))))
const compiled=await build.build({entryPoints:['src/study.jsx'],bundle:true,format:'iife',loader:{'.webm':'base64'},write:false,minify:true,charset:'utf8',target:['safari16','chrome112'],jsx:'automatic',jsxImportSource:'preact'})
const style=['shell','kit','inputs','editing','layers','interval','handbook'].map(x=>read('src/'+x+'.css')).join('\n')
const page='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GenUI 组件手册 · 0.11</title><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; media-src data:; base-uri \'none\'; form-action \'none\'"><style>'+style+'</style></head><body><div id="study"></div><script>/* Preact\n'+read('node_modules/preact/LICENSE')+'*/\n'+compiled.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
fs.writeFileSync('out/GenUI-11.html',page)
