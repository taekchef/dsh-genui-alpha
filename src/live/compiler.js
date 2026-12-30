// This module lives in the dedicated Worker. Generated render and projection
// functions run only inside the guest VM. No author callback runs during parsing.
import { Parser } from 'acorn'
import jsx from 'acorn-jsx'
import { generate } from 'astring'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { mdxFromMarkdown } from 'mdast-util-mdx'
import { mdxjs } from 'micromark-extension-mdxjs'
import { gfmTable } from 'micromark-extension-gfm-table'
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table'
import { mathSyntax, mathNodes } from './tex.js'
import { allowsChild, normalizeTextColor, specs, textTones } from './catalog.js'
import { acceptsLayout, formatting, sourceTag } from './layout-stream.js'
import { stateDeclarations, usesPair } from './declarations.js'
import { projection } from './projection.js'
import { normalizeSvg, svgTags } from './svg.js'
import { checkpoints, maxSource } from '../shared/live.js'

const JS = Parser.extend(jsx({allowNamespaces:false}))
const syntax = {ecmaVersion:2022}

// A standalone XML comment is a token with no output node. Leave the
// original source intact, including offsets for diagnostics and controls.
function commentLine(effects,ok,nok) {
  let at=0,dashes=0
  return start
  function start(code) {
    if(code!=='<!--'.charCodeAt(at))return nok(code)
    if(!at)effects.enter('liveComment')
    effects.consume(code)
    return ++at===4 ? body : start
  }
  function body(code) {
    if(code===null||code<=-3)return nok(code)
    if(dashes===2){
      if(code!==62)return nok(code)
      effects.consume(code)
      return end
    }
    dashes=code===45 ? dashes+1 : 0
    effects.consume(code)
    return body
  }
  function end(code) {
    if(code===null||code<=-3){
      effects.exit('liveComment')
      return ok(code)
    }
    // Space, tab, or the rest of a tab stop.
    if(code!==32 && code!==-2 && code!==-1)return nok(code)
    effects.consume(code)
    return end
  }
}

// MDX normally throws on '<!' before any text is parsed. Inside a
// paragraph, defer this one construct to the text parser: it might be
// part of a multiline code span, a template or a JSX attribute.
const mdx=mdxjs({addResult:true,acornOptions:syntax})
const jsxFlow=mdx.flow[60][0] // '<'
const comment={name:'liveComment',tokenize:commentLine}
mdx.flow[60][0]={...jsxFlow,tokenize(effects,ok,nok){
  const fallback=jsxFlow.tokenize.call(this,effects,ok,nok)
  return this.interrupt ? effects.check(comment,nok,fallback) : effects.attempt(comment,ok,fallback)
}}
mdx.text[60].unshift({tokenize(effects,ok,nok){
  const lineStart=this.previous<=-3 || this.events.at(-1)?.[1].type==='linePrefix'
  return lineStart ? commentLine(effects,ok,nok) : nok
}})

// In prose, x<10 and 0<x<10 are comparisons. Consume literal text only
// when the sequence cannot open a JSX tag. Leave code, expressions, and
// the original offsets used for streaming and diagnostics untouched.
mdx.text[60].unshift({tokenize(effects,ok,nok){
  return code=>{
    effects.enter('data')
    effects.consume(code)
    return next
  }
  function next(code) {
    if (code===61 || code>=48 && code<=57 || code===45 || code===46) return done(code)
    if (!(code>=65 && code<=90 || code>=97 && code<=122)) return nok(code)
    effects.consume(code)
    return after=>after===60 || after===8804 ? done(after) : nok(after)
  }
  function done(code) {
    effects.exit('data')
    return ok(code)
  }
}})

// A later reference definition must not reinterpret an already committed paragraph.
const markdown = {
  extensions:[mdx,gfmTable(),mathSyntax,{
    disable:{null:['definition']},
    // MDX expressions and inline components can touch emphasis without a
    // space, e.g. 共**{n}**件. Keep the original source offsets intact.
    attentionMarkers:{null:Array.from('{}<>',c=>c.charCodeAt(0))}
  }],
  mdastExtensions:[mdxFromMarkdown(),gfmTableFromMarkdown(),mathNodes]
}
const strict = '"use strict";\n'
const componentName = /^[A-Z][$\p{ID_Continue}]*$/u
const emphasis = {strong:'Bold',em:'Emphasis'}
const arity = {useState:1, useInspect:3, useDrag:2}
// Only names interpreted by the compiler need to be reserved. Plain helper
// objects live in the outer JS scope and can be shadowed like any other name.
// Existing answers can have a local Stop (e.g. a bus stop) or a RuleX.
// Plot layers and SVG definitions may be shadowed by local components.
const reserved = new Set([...Object.keys(arity),...Object.keys(specs).filter(k=>
  specs[k].family!=='plot' && (specs[k].family!=='scene'||specs[k].result==='geometry'))])
const forbidden = new Set(['constructor','prototype','__proto__'])
const literal = value => ({type:'Literal', value})
const expression = node => node.data.estree.body[0]?.expression
const id = name => ({type:'Identifier', name})
const call = (name, args) => ({type:'CallExpression', callee:id(name), arguments:args})
const obj = fields => ({type:'ObjectExpression', properties:fields.map(([name,value])=>({
  type:'Property', key:literal(name), value, kind:'init'
}))})

// Only needed for spread syntax. Check own data descriptors inside QuickJS,
// never invoke accessors as part of the prop merge. Alternating literal/spread
// chunks distinguish a declared share from dynamically supplied names.
const merge = String.raw`function __liveMerge(...chunks) {
  const out = {}
  for (let i=0; i<chunks.length; i++) {
    const chunk = chunks[i]
    if (!chunk || typeof chunk!=="object" ||
        ![Object.prototype,null].includes(Object.getPrototypeOf(chunk))) throw "PROP"
    for (const k of Object.keys(chunk)) {
      const d = Object.getOwnPropertyDescriptor(chunk,k)
      if (!Object.hasOwn(d,"value") || Object.hasOwn(out,k) ||
          ["constructor","prototype","__proto__"].includes(k) ||
          (i%2 && (k==="share" || k.startsWith("__live")))) throw "PROP"
      out[k] = d.value
    }
  }
  return out
}
`

function problem(source, code, at, reason) {
  const start = Math.min(source.length, Math.max(0, at ?? 0))
  const lines = source.slice(0,start).split('\n')
  const line = lines.length, column = lines.at(-1).length+1
  throw Object.assign(new SyntaxError('第 '+line+' 行第 '+column+' 列，'+reason), {
    code, line, column, at:{start,end:Math.min(start+1,source.length)}, scope:'unit'
  })
}

const prose=()=>({logic:[], offset:0, doc:0})
function leadingState(source) {
  if (!/^(?:[ \t]*\n)*const\s/.test(source)) return
  // The first top-level JSX line must follow a complete strict declaration
  // list. Keep the original offsets, including in hook and attachment sites.
  const doc=source.search(/^<(?=[A-Z]|svg\b)/m)
  if (doc<0) return
  let logic
  try { logic=JS.parse(strict+source.slice(0,doc),syntax).body.slice(1) }
  catch (e) { if (e instanceof SyntaxError) return; throw e }
  const pairs=stateDeclarations(logic)
  if (pairs) return {logic,offset:-strict.length,doc,pairs}
}

// A line inside a multiline template or comment isn't a delimiter. Only the
// first candidate preceded by a complete strict-mode program can close @js.
function split(source, open, budget) {
  const start = /^(?:[ \t]*\n)*@js[ \t]*(?:\n|$)/.exec(source)?.[0].length
  if (!start) return leadingState(source) ?? prose()
  return logicAt(source,start,source.length,open,budget)
}

function logicAt(source,start,end,open,budget) {
  let count = 0, first
  const marker=/^@end[ \t]*(?:\n|$)/gm
  marker.lastIndex=start
  for (const m of source.matchAll(marker)) {
    if (m.index>=end) break
    budget(m.index)
    if (++count>32) problem(source,'BUDGET',m.index,'@end 候选不能超过 32 处')
    try {
      const ast = JS.parse(strict+source.slice(start,m.index),syntax)
      return {logic:ast.body.slice(1), offset:start-strict.length, doc:m.index+m[0].length}
    } catch (e) {
      if (e instanceof RangeError) throw e
      first ??= Number.isInteger(e.pos) ? start+e.pos-strict.length : start
    }
  }
  if (open) return null
  problem(source,'SYNTAX',first ?? end, count ? '请检查 @js 内的 JavaScript 和 JSX 语法' : '请用独占一行的 @end 结束逻辑区')
}

// A later @js is a Markdown flow block. Let the Markdown parser decide
// where a block may start: code fences, inline examples, JSX attributes
// and expressions must never become executable by splitting on a string.
function logicBlocks(source,doc,end,budget) {
  const marker=/@js[ \t]*(?:\n|$)/y
  function tokenize(effects,ok,nok) {
    const now=this.now, start=doc+now().offset
    marker.lastIndex=start
    if (this.interrupt || now().column!==1 || !marker.test(source)) return nok
    const block=logicAt(source,marker.lastIndex,end,false,budget)
    const stop=block.doc-Number(source[block.doc-1]==='\n')
    const token=effects.enter('liveLogic')
    token.block=block
    return consume
    function consume(code) {
      if (doc+now().offset>=stop || code===null) {
        effects.exit('liveLogic')
        return ok(code)
      }
      // Micromark links flow chunks at physical line endings.
      if (code<=-3) effects.enter('liveLogicLine')
      effects.consume(code)
      if (code<=-3) effects.exit('liveLogicLine')
      return consume
    }
  }
  return {flow:{64:{name:'liveLogic',concrete:true,tokenize}}}
}

const logicNodes={
  enter:{liveLogic(token){this.enter({type:'liveLogic',block:token.block},token)}},
  exit:{liveLogic(token){this.exit(token)}}
}

function bindings(pattern, visit) {
  if (!pattern) return
  switch (pattern.type) {
    case 'Identifier': return visit(pattern)
    case 'RestElement': return bindings(pattern.argument,visit)
    case 'AssignmentPattern': return bindings(pattern.left,visit)
    case 'ObjectPattern': return pattern.properties.forEach(p=>bindings(p.value ?? p.argument,visit))
    case 'ArrayPattern': return pattern.elements.forEach(p=>bindings(p,visit))
  }
}

function jsxText(value) {
  const lines = value.replaceAll('\t',' ').split('\n')
  return lines.map((s,i)=>{
    if (i) s=s.trimStart()
    if (i<lines.length-1) s=s.trimEnd()
    return s
  }).filter(Boolean).join(' ')
}

// Formatting between structural children is not an extra grid cell, SVG
// shape or control value. Do not cross a text or custom component boundary.
function structuralChildren(node,name){
  const slot=specs[sourceTag(name)]?.children
  if(!['none','svgExtras','geometry','definitions','stops','shapes','marks','oneScene','number|string|null'].includes(slot) &&
     !['Grid','Split','Row','Stack'].includes(name))return
  function clean(parent){
    if(name==='Stack' && sentence(parent.children))return
    parent.children=parent.children.filter(c=>!formatting(c))
    for(const c of parent.children){
      const tag=c.openingElement?.name.name??c.name
      if(c.type==='paragraph'||c.type==='JSXFragment'||tag===null||specs[tag]?.result==='transparent')clean(c)
    }
  }
  clean(node)
}

// In a Stack the prose "remaining {n} days" is one item in either syntax,
// whether or not a newline gave it a Markdown paragraph of its own.
function sentence(children){
  return children.some(c=>['text','JSXText'].includes(c.type) ? c.value.trim() :
      ['strong','emphasis','inlineCode','link','liveMath'].includes(c.type)) &&
    children.every(c=>{
      if(c.type==='mdxTextExpression')return !jsxResult(expression(c))
      if(c.type==='JSXExpressionContainer')return !jsxResult(c.expression)
      if(c.type==='mdxJsxTextElement')return c.name==='Value'
      if(c.type==='JSXElement')return c.openingElement.name.name==='Value'
      return ['text','JSXText','strong','emphasis','inlineCode','link','liveMath','break'].includes(c.type)
    })
}

// Inspect the original syntax: after lowering, {"8"} and plain 8 both
// look like string literals. MDX can wrap a multiline child in a paragraph.
function valueText(node) {
  const only = n => n.children.length===1 ? n.children[0] : null
  let child=only(node)
  if (child?.type==='paragraph') child=only(child)
  if (child?.type!=='text' && child?.type!=='JSXText') return
  const text=child.value.trim().replace(/^([+-]?)\.(?=\d)/,(_,sign)=>sign+'0.')
  const match=/^[+-]?(0|[1-9]\d*)(?:\.(\d*[1-9])0*|\.0+)?$/.exec(text)
  if (!match) return
  // Ignore trailing fractional zeros, but never silently change digits.
  const number=Number(text), magnitude=Math.abs(number)
  if (magnitude>Number.MAX_SAFE_INTEGER) return
  const canonical=match[1]+(match[2]?'.'+match[2]:'')
  // Number prints magnitudes below 1e-6 in scientific notation.
  const decimal=String(magnitude).replace(/^(\d)\.?(\d*)e-(\d+)$/,
    (_,first,rest,places)=>'0.'+'0'.repeat(places-1)+first+rest)
  if (decimal===canonical) return literal(number)
}

function lower(source, script, tree) {
  const {logic,offset,doc} = script
  const shares = [], sites = [], names = new Set(), placements=new Map()
  const known = new WeakMap()
  const functions = new Map(), maps=[]
  let mapSpace=maxSource/4
  let spreads = false
  function fail(code, pos, reason) { problem(source,code,pos,reason) }
  function scope(parent, statements, base, params=[], fn) {
    const locals = Object.create(parent)
    function declare(n) {
      if (reserved.has(n.name) || n.name.startsWith('__live')) {
        fail('NAME',base+n.start,'请为变量换一个没有被系统占用的名字')
      }
      locals[n.name]=base+n.start
    }
    for (const p of params) bindings(p,declare)
    if (fn) declare(fn)
    for (const n of statements) {
      if (n.type==='VariableDeclaration') for (const d of n.declarations) {
        bindings(d.id,declare)
        if(n.kind==='const' && d.id.type==='Identifier' && d.init?.type==='ArrowFunctionExpression')
          functions.set(base+d.id.start,{fn:d.init,scope:locals})
      }
      if (n.type==='FunctionDeclaration' || n.type==='ClassDeclaration') declare(n.id)
    }
    return locals
  }
  let root = scope(null,logic,offset)
  function location(node, base) {
    return node.position
      ? {start:doc+node.position.start.offset,end:node.position.end && doc+node.position.end.offset}
      : {start:base+node.start,end:base+node.end}
  }

  // A labelled Field with one literal control is shorthand for placing the
  // label on that control. Lower before checking required props in both
  // syntaxes. Keep the input's real site (and any explicit share) intact.
  function labeledControl(node,base) {
    const open=node.openingElement ?? node
    const key=a=>a.name?.name ?? a.name
    if(!open.attributes.some(a=>key(a)==='label') ||
       !open.attributes.every(a=>['key','label'].includes(key(a))))return
    const kids=node.children.length===1 && node.children[0].type==='paragraph'
      ? node.children[0].children : node.children
    const child=kids[0],input=child?.openingElement ?? child
    const spec=specs[input?.name?.name ?? input?.name]
    if(kids.length!==1 || spec?.result!=='block' || spec.children!=='none' ||
       spec.props.label!=='string!' || !spec.props.onChange || !input.attributes)
      fail('CHILD',location(node,base).start,'Field 的标签只能对应一个输入控件，请给多个控件分别写 label')
    const attributes=[...open.attributes,...input.attributes]
    return child.openingElement ? {...child,openingElement:{...input,attributes}} : {...child,attributes}
  }

  // Resolve statically known placements only. Mapped children, conditions and
  // local component returns are checked after expansion at the VM boundary.
  function checkChildren(parent,children) {
    for (const c of children) {
      const child=known.get(c)
      if (!child) continue
      if (!allowsChild(parent,child.name)) fail('CHILD',child.start,child.name+' 不能放在这里，请检查父组件')
      if (parent==='Press' || specs[child.name]?.result==='transparent') checkChildren(parent,child.children)
    }
  }

  // Acorn JSX and MDX elements share one lowering/validation path. Resolve
  // author components as lexical identifiers, built-ins as literal names.
  function element(node, name, attrs, children, locals, base, internal=false) {
    const {start,end} = location(node,base)
    // Both Markdown and a local JSX component may spell inline emphasis this
    // way. Lower to Markdown nodes only, with no browser attrs or spreads.
    if (!internal && Object.hasOwn(emphasis,name)) {
      if (attrs.some(a=>a.key!=='key')) fail('PROP',start,'行内强调只接收文字内容和 key')
      name=emphasis[name]
      internal=true
    }
    const svg=!internal && Object.hasOwn(svgTags,name)
    if (svg) name=svgTags[name]
    const spec = Object.hasOwn(specs,name) && (svg || internal || !(name in locals)) ? specs[name] : null
    const drawing = spec?.family==='scene' || name==='Scene'
    if (!internal && (!componentName.test(name) || (!spec && !(name in locals)))) {
      fail('NAME',start,'请使用内置组件，或先定义大写开头的局部组件')
    }
    if (name==='Value' && children.length===1) children[0]=valueText(node) ?? children[0]
    // Keep an explicit children prop in evaluation order (including spread
    // conflicts), but check its content exactly as nested JSX/MDX.
    let inputs = children
    const fields = Object.create(null), chunks = []
    let group, publicKey
    let current = [['__liveSite',literal(start)]]
    if (internal && name==='Text' && node.children.some(c=>c.type==='mdxTextExpression'||c.type==='JSXExpressionContainer'))
      current.push(['__liveProse',literal(true)])
    if (!spec && !internal) current.push(['__liveDef',literal(locals[name])])
    for (const {key,value,pos,quoted} of attrs) {
      if (key===null) {
        chunks.push(obj(current),value)
        current=[]
        continue
      }
      if (typeof key!=='string' || !key || key.includes(':') || key in fields || forbidden.has(key) || key.startsWith('__live')) {
        fail('PROP',pos,'属性重复或不受该组件支持，请核对名称')
      }
      if (key==='children') {
        if (children.length) fail('CHILD',pos,'请在 children 属性和标签内容中选一种写法')
        inputs = [value]
      }
      if (spec?.props.tone==='textTone' && (key==='color' || key==='tone') &&
          value.type==='Literal' && !textTones.includes(value.value)) {
        fail('PROP',pos,'文字颜色可用 '+textTones.join('、'))
      }
      if(key==='dropGroup' && spec) {
        if(!quoted || forbidden.has(value.value) || !/^[\p{L}\p{N}_-]{1,32}$/u.test(value.value))
          fail('PROP',pos,'dropGroup 需要固定组名')
        group=value.value
      }
      if(key==='drag' && quoted && typeof value.value==='string' && value.value.length<=128)publicKey=value.value
      if (key==='share') {
        if (!quoted || !['Slider','Switch'].includes(name) || forbidden.has(value.value) ||
            !/^[\p{L}\p{N}_-]{1,32}$/u.test(value.value) || names.has(value.value)) {
          fail('SHARE',pos,'share 需要不重复的静态字段名，直接写在滑块或开关上')
        }
        names.add(value.value)
        shares.push({tag:name,name:value.value,start,end})
      }
      fields[key]=pos
      current.push([key,value])
    }
    // Check the attribute names here and the actual dimensions after
    // evaluation, including width/height contributed by a spread.
    if(name==='Scene'){
      delete fields.xmlns
      if(!chunks.length && !('box' in fields || 'viewBox' in fields) && ('width' in fields)!==('height' in fields))
        fail('PROP',start,'Scene 的 width 和 height 需要成对填写，也可只写 viewBox')
    }
    if (drawing) normalizeSvg(name,fields,spec.props,ok=>{
      if (!ok && !chunks.length) fail('PROP',start,'请勿重复指定图形属性')
    },svg)
    if (spec) {
      if (spec.children==='none' && inputs.length) {
        if ((name!=='Checkbox' && name!=='Switch') || 'label' in fields)
          fail('CHILD',start,name+' 不接收子项')
        // Plain children can supply the accessible name. The VM checks
        // their actual types after forwarding through a local component.
        fields.label=start
      }
      normalizeTextColor(name,fields,ok=>{
        if (!ok) fail('PROP',fields.color,'color 和 tone 只能指定一个')
      })
      if (spec.props.tone==='textTone' && 'muted' in fields) {
        if ('tone' in fields) fail('PROP',fields.muted,'muted、color 和 tone 只能指定一个')
        delete fields.muted
      }
      if ((name==='Checkbox' || name==='Switch') && 'checked' in fields) {
        if ('value' in fields) fail('PROP',fields.checked,'checked 和 value 只能指定一个')
        fields.value=fields.checked
        delete fields.checked
      }
      if (spec.props.onPress && 'onClick' in fields) {
        if ('onPress' in fields) fail('PROP',fields.onClick,'onClick 和 onPress 只能指定一个')
        delete fields.onClick
      }
      for (const [key,pos] of Object.entries(fields)) {
        if (key==='children') continue
        // The guest folds this input into the single scalar child after
        // spreads are resolved. It never becomes a renderer property.
        if (name==='Value' && key==='value') {
          if (inputs.length) fail('CHILD',pos,'Value 的内容只能在属性或子项中写一次')
          continue
        }
        if (!Object.hasOwn(spec.props,key) && key!=='key' && key!=='layout') {
          fail('PROP',pos,'属性不受该组件支持，请核对名称')
        }
      }
      // Independent checklists and disclosures own their state only when
      // the author omits both sides of the binding. Spreads resolve in the VM.
      const flag=name==='Checkbox'?'value':name==='Disclosure'?'open':null
      const independent=flag && !(flag in fields) && !('onChange' in fields)
      if (!chunks.length) for (const [k,t] of Object.entries(spec.props)) {
        if (!t.endsWith('!') || k in fields) continue
        if (independent && (k===flag || k==='onChange')) continue
        // A permanently locked input can display a value without an edit
        // handler. Dynamic flags can unlock later and still need a binding.
        if (k==='onChange' && attrs.some(a=>(a.key==='disabled'||a.key==='readOnly') &&
          a.value.type==='Literal' && a.value.value===true)) continue
        fail('PROP',start,name+' 缺少 '+k+' 属性')
      }
    }
    if (chunks.length) spreads=true
    if(name==='Handle' && mapSpace>0){
      const handler=attrs.find(a=>a.key==='onChange')?.value
      const plan=handler && (projection(handler,locals,functions,true) ?? projection(handler,locals,functions,false))
      if(plan){
        const code=generate(plan.map)
        if(code.length<=mapSpace){
          mapSpace-=code.length
          maps.push([start,obj([['point',literal(plan.point)],['map',plan.map]])])
          // Read only lexical identifiers. A forward reference in a closure
          // must not turn a valid render into a temporal-dead-zone error.
          const read={type:'ArrowFunctionExpression',params:[],body:plan.args}
          current.push(['__liveArgs',call('__liveRead',[read])])
        }
      }
    }
    const props = chunks.length ? call('__liveMerge',[...chunks,obj(current)]) : obj(current)
    if(group)placements.set(start,{tag:name,group,publicKey})
    // Identity comes from the real opening offset, including on a growing
    // layout. In postorder only finished sites form a stable prefix.
    if (end!==undefined) sites.push({name,start,end})
    const result=call('__liveH',[spec || internal ? literal(name) : id(name),props,...children])
    if (spec || internal) {
      // Markdown may parse a paired block between lines of prose as an
      // inline tag. The guest unwraps the implicit paragraph after expansion.
      if (spec?.result!=='transparent') checkChildren(internal&&name==='Paragraph'?null:name,inputs)
      known.set(result,{name,start,children:inputs})
    }
    return result
  }

  // Only direct hook initializers at component scope receive a stable slot.
  function statements(nodes, locals, base, component) {
    for (const n of nodes) {
      if (n.type==='VariableDeclaration' && component) {
        for (const d of n.declarations) {
          d.id=js(d.id,locals,base)
          if (d.init) d.init=js(d.init,locals,base,true,d.id.name)
        }
      } else js(n,locals,base)
    }
  }
  let asyncScope = false
  function js(n,locals,base,hook=false,binding) {
    const pos = base+n.start
    switch (n.type) {
      case 'ImportExpression':
      case 'ImportDeclaration': fail('SYNTAX',pos,'片段不导入模块')
      case 'MetaProperty':
        if (n.meta.name==='import') fail('SYNTAX',pos,'片段不导入模块')
        return n
      case 'AwaitExpression':
        if (!asyncScope) fail('SYNTAX',pos,'请把 await 放在异步函数内')
        break
      case 'Identifier':
        if (n.name.startsWith('__live')) fail('NAME',pos,'请勿使用系统保留的 __live 前缀')
        return n
      case 'FunctionDeclaration':
      case 'ArrowFunctionExpression':
      case 'FunctionExpression': {
        const body = n.body.type==='BlockStatement' && n.body.body
        const nested = scope(locals,body || [],base,n.params,n.id)
        for (const p of n.params) js(p,nested,base)
        const outer = asyncScope
        asyncScope = n.async
        if (body) statements(body,nested,base,componentName.test(binding ?? n.id?.name))
        else n.body=js(n.body,nested,base)
        asyncScope = outer
        return n
      }
      case 'CatchClause':
        locals=scope(locals,[],base,[n.param])
        break
      case 'VariableDeclaration':
        locals=scope(locals,[n],base)
        break
      case 'BlockStatement':
        statements(n.body,scope(locals,n.body,base),base,false)
        return n
      case 'CallExpression': {
        const name=n.callee.name
        if (Object.hasOwn(arity,name)) {
          if (!hook) fail('HOOK',pos,'请在根或组件顶层用变量接收 '+name)
          const count=arity[name]
          if (n.arguments.length>count || n.arguments.some(a=>a.type==='SpreadElement')) {
            fail('HOOK',pos,'请直接传入 '+name+' 的参数')
          }
          while(n.arguments.length<count) n.arguments.push({type:'UnaryExpression',operator:'void',prefix:true,argument:literal(0)})
          n.arguments.push(literal(pos))
        }
        break
      }
      case 'JSXFragment':
      case 'JSXElement': {
        const opening=n.openingElement
        structuralChildren(n,opening?.name.name)
        const compact=opening?.name.name==='Stack' && n.children.length>1 && sentence(n.children)
        if(opening?.name.name==='Field' && n.children.length){
          const input=labeledControl(n,base)
          if(input)return js(input,locals,base)
        }
        const attrs=(opening?.attributes || []).map(a=>{
          if (a.type==='JSXSpreadAttribute') return {key:null,value:js(a.argument,locals,base)}
          const v=a.value
          return {key:a.name.name,pos:base+a.start,quoted:v?.type==='Literal',
            value:!v?literal(true):v.type==='Literal'?literal(v.value):js(v.expression ?? v,locals,base)}
        })
        const children=[]
        for (const c of n.children) {
          if (c.type==='JSXText') {
            const text=jsxText(c.value)
            if (text) children.push(literal(text))
          } else if (c.expression?.type!=='JSXEmptyExpression') {
            children.push(js(c.expression ?? c,locals,base))
          }
        }
        const items=compact ? [element({...n,start:opening.end,end:n.closingElement.start},'Text',[],children,locals,base,true)] : children
        return element(n,opening?opening.name.name:'Fragment',attrs,items,locals,base)
      }
    }
    for (const [k,v] of Object.entries(n)) {
      if (Array.isArray(v)) {
        for (let i=0;i<v.length;i++) if (v[i]?.type) v[i]=js(v[i],locals,base)
      } else if (v?.type) n[k]=js(v,locals,base)
    }
    return n
  }

  // An SVG label takes plain text like JSX. MDX may have mistaken the
  // multiplications in "a*{n}*b" for emphasis. Restore the actual delimiters
  // but still lower each expression and check every child normally.
  function labelText(n){
    if(n.type==='paragraph')return n.children.flatMap(labelText)
    if(n.type!=='emphasis' && n.type!=='strong')return md(n,true)
    const marker=source[doc+n.position.start.offset].repeat(n.type==='strong'?2:1)
    return [literal(marker),...n.children.flatMap(labelText),literal(marker)]
  }

  function md(n,inside=false,stack=false) {
    const pos=doc+n.position.start.offset
    const kids=()=>n.children.flatMap(c=>md(c,inside))
    function block(name,props={},children=kids()) {
      return element(n,name,Object.entries(props).map(([key,v])=>({key,value:literal(v),pos})),children,root,doc,true)
    }
    switch(n.type) {
      case 'liveMath': return block('Formula',{display:n.display},[literal(n.value)])
      case 'table': return block('MarkdownTable',{},n.children.map((row,i)=>
        element(row,'MarkdownRow',[],row.children.map((cell,j)=>{
          const props=[{key:'header',value:literal(!i),pos}]
          if (n.align[j]) props.push({key:'align',value:literal(n.align[j]),pos})
          return element(cell,'MarkdownCell',props,cell.children.flatMap(c=>md(c,true)),root,doc,true)
        }),root,doc,true)))
      case 'paragraph':
        // Keep Markdown paragraphs intact in a Stack, including unstyled
        // interpolations. Explicit JSX siblings still define their own items.
        if (stack && sentence(n.children)) return block('Text')
        if (inside || n.children.every(c=>c.type==='mdxJsxTextElement' || (c.type==='text' && !c.value.trim()))) {
          return n.children.flatMap(c=>md(c,true))
        }
        return block('Paragraph')
      case 'text': return inside && !n.value.trim() && n.value.includes('\n') ? [] : literal(n.value)
      case 'heading': return block('Heading',{level:n.depth})
      case 'strong': return block('Bold')
      case 'emphasis': return block('Emphasis')
      case 'list': return block('List',n.ordered?{ordered:true,start:n.start}:{ordered:false})
      case 'listItem': return block('Item')
      case 'blockquote': return block('Quote')
      case 'break': return block('Break',{},[])
      case 'thematicBreak': return block('Rule',{},[])
      case 'link': return [...kids(),literal('（'+n.url+'）')]
      case 'inlineCode': return block('Code',{},[literal(n.value)])
      case 'code': return block('CodeBlock',{},[literal(n.value)])
      case 'mdxJsxFlowElement':
      case 'mdxJsxTextElement': {
        structuralChildren(n,n.name)
        if(n.name==='Field' && n.children.length){
          const input=labeledControl(n,doc)
          if(input)return md(input,inside,stack)
        }
        const attrs=n.attributes.map(a=>{
          if (a.type==='mdxJsxExpressionAttribute') return {key:null,value:js(expression(a).properties[0].argument,root,doc)}
          const v=a.value
          return {key:a.name, pos:doc+a.position.start.offset, quoted:typeof v==='string',
            value:v===null?literal(true):typeof v==='string'?literal(v):js(expression(v),root,doc)}
        })
        const inStack=n.name==='Stack' || stack && (n.name===null || specs[n.name]?.result==='transparent')
        const content=inStack && n.type==='mdxJsxTextElement' && n.children.length>1 && sentence(n.children)
          ? [{type:'paragraph',children:n.children,position:{start:n.children[0].position.start,end:n.children.at(-1).position.end}}]
          : n.children
        const children=content.flatMap(specs[sourceTag(n.name)]?.children==='svgText'?labelText:c=>md(c,true,inStack))
        return element(n,n.name ?? 'Fragment',attrs,children,root,doc)
      }
      case 'mdxFlowExpression':
      case 'mdxTextExpression':
        return expression(n) ? js(expression(n),root,doc) : []
      default: fail('SYNTAX',pos,'请使用普通 Markdown、表达式或组件，图片请用 Image')
    }
  }
  // Append in reading order. A later declaration sees earlier bindings
  // without hoisting names into already mounted controls. Spread the next
  // section into the same flat array so all prior identities stay intact.
  statements(logic,root,offset,true)
  const programTree={type:'Program',body:[...logic]}
  let current=programTree.body, body=[]
  for (const node of tree.children) {
    if (node.type!=='liveLogic') {
      const content=md(node)
      if (Array.isArray(content)) body.push(...content)
      else body.push(content)
      continue
    }
    const block=node.block
    checkChildren(null,body)
    if (!body.length) fail('SYNTAX',doc+node.position.start.offset,'请在逻辑区之间写入可显示的内容')
    root=scope(root,block.logic,block.offset)
    statements(block.logic,root,block.offset,true)
    const next={type:'BlockStatement',body:[...block.logic]}
    const fn={type:'ArrowFunctionExpression',params:[],body:next}
    body.push({type:'SpreadElement',argument:{type:'CallExpression',callee:fn,arguments:[]}})
    current.push({type:'ReturnStatement',argument:{type:'ArrayExpression',elements:body}})
    current=next.body
    body=[]
  }
  checkChildren(null,body)
  if (!body.length) fail('SYNTAX',doc,'请在逻辑区之后写入可显示的内容')
  current.push({type:'ReturnStatement',argument:{type:'ArrayExpression',elements:body}})
  const program=generate(programTree)
  // Bind generated calls outside the author scope. Names such as h (height)
  // remain usable in root formulas, function arguments and loop variables.
  const read=maps.length?'function __liveRead(f){try{return f()}catch{}}\n':''
  const code = 'function(){\n'+strict+read+(spreads?merge:'')+'return ((__liveH)=>{\n'+program+'\n})(h)\n}'
  return {code,sites,shares,placements,maps:generate(obj(maps))}
}

// A fenced code block inside a list or quote can auto-close before the last node.
function closedCode(node,source) {
  if (node.type!=='code') return !node.children || node.children.every(n=>closedCode(n,source))
  const raw=source.slice(node.position.start.offset,node.position.end.offset)
  const opener=/^(?:~{3,}|\x60{3,})/.exec(raw)?.[0]
  const closer=/\n[ >\t]*(~{3,}|\x60{3,})[ \t]*$/.exec(raw)?.[1]
  return !opener || !!closer?.startsWith(opener)
}

// A Scene already has a coordinate system. Only append whole layers,
// never half a group (which could carry its own transform or action).
const growing=new Set(['Stack','Surface','Box','Theme','Fragment','Scene',null])
function layout(node) {
  if (node.type!=='mdxJsxFlowElement' || node.position.end ||
      node.attributes.some(a=>!a.name || ['drag','dropGroup','onDrop'].includes(a.name))) return false
  // Without declared coordinates the browser needs the complete drawing
  // to fit it once. Avoid resizing the viewport with each extra path.
  if (sourceTag(node.name)==='Scene' && !node.attributes.some(a=>['viewBox','box','width'].includes(a.name))) return false
  return growing.has(sourceTag(node.name)) || acceptsLayout(node)
}

// Look through inline formatting, including a Value's two spellings.
// Braces in code, comments or unrelated props do not seal a result.
function resultParagraph(node) {
  let prose=false, value=false
  function visit(child) {
    if (child.type==='text' && child.value.trim()) prose=true
    else if (child.type==='mdxTextExpression' && expression(child)) value=true
    else if (child.type==='mdxJsxTextElement') {
      if (child.name==='Value' && child.attributes.some(a=>
        (a.name==='value' || a.name==='children') && a.value?.type==='mdxJsxAttributeValueExpression')) value=true
      child.children.forEach(visit)
    }
    else if (['strong','emphasis','link'].includes(child.type)) child.children.forEach(visit)
  }
  node.children.forEach(visit)
  return prose && value
}

// Look for a JSX result, not just angle brackets inside strings, comparisons
// or comments. A condition can be false until the reader changes an input.
function jsxResult(node) {
  switch (node?.type) {
    case 'JSXElement': case 'JSXFragment': return true
    case 'ArrayExpression': return node.elements.some(jsxResult)
    case 'ConditionalExpression': return jsxResult(node.consequent) || jsxResult(node.alternate)
    case 'LogicalExpression': return jsxResult(node.left) || jsxResult(node.right)
    case 'ChainExpression': return jsxResult(node.expression)
    case 'CallExpression': return node.arguments.some(arg=>{
      if (arg.type!=='ArrowFunctionExpression' && arg.type!=='FunctionExpression') return false
      return arg.body.type==='BlockStatement'
        ? arg.body.body.some(s=>s.type==='ReturnStatement' && jsxResult(s.argument))
        : jsxResult(arg.body)
    })
    default: return false
  }
}

function complete(parent,text) {
  const last=parent.children.at(-1)
  if (!last?.position.end || text.slice(last.position.end.offset).trim()) return false
  if (last.type==='mdxJsxFlowElement') return true
  const tag=sourceTag(parent.name)
  if (tag==='Scene' && last.type==='mdxFlowExpression') return !!expression(last)
  const document=parent.type==='root' || tag!=='Scene' && growing.has(tag)
  if (document && last.type==='mdxFlowExpression') return jsxResult(expression(last))
  // MDX groups adjacent paired tags in a paragraph. A blank line seals
  // it. Within layouts md() flattens these tags, so we can also commit
  // them when a later Setext underline cannot legally turn them into a
  // heading. Otherwise even a completed child could acquire a new parent.
  if (last.type!=='paragraph') return false
  const sealed=/\n[ \t]*\n$/.test(text)
  if (sealed && document && resultParagraph(last)) return true
  if (!last.children.every(c=>
    c.type==='mdxJsxTextElement' || c.type==='text' && !c.value.trim())) return false
  return sealed || (parent.type!=='root' &&
    last.children.some(c=>Object.hasOwn(svgTags,c.name) || specs[c.name] && !allowsChild('Heading',c.name)))
}

// Offsets inside diagnostics and component identities use normalized LF. The
// committed length indexes the raw input so callers can compare source bytes.
function normalizedEnd(body,source,length) {
  if (length===body.length) return source.length
  let end=length
  if (source.length!==body.length) {
    for (const m of body.matchAll(/\r\n/g)) {
      if (m.index>=length) break
      end--
    }
  }
  return end
}

function parse(source,doc,end,open,budget) {
  const text=source.slice(doc,end)
  // Observe the parser's actual stack. Never synthesize closing tags or
  // try to balance JSX inside JS strings, expressions and Markdown fences.
  let stack
  const observe={enter:{mdxJsxFlowTagMarker(){stack=this.stack}}}
  const options={...markdown,mdastExtensions:[...markdown.mdastExtensions]}
  if (open) options.mdastExtensions.push(observe)
  if (/^@js[ \t]*$/m.test(text)) {
    options.extensions=[...markdown.extensions,logicBlocks(source,doc,end,budget)]
    options.mdastExtensions.push(logicNodes)
  }
  try {
    const tree=fromMarkdown(text,options)
    return open && (!complete(tree,text) || !closedCode(tree,text)) ? null : tree
  } catch (e) {
    if (e instanceof RangeError || e instanceof SyntaxError && e.at) throw e
    if (open) {
      // Only EOF lacks a place. Mismatched tags and cross-paragraph
      // closures have a real location and must never authorize a frame.
      if (e.source!=='mdast-util-mdx-jsx' || e.ruleId!=='end-tag-mismatch' || e.place ||
          !stack || stack.length<2 || stack[0].type!=='root' || !stack.slice(1).every(layout)) return null
      return complete(stack.at(-1),text) && closedCode(stack[0],text) ? stack[0] : null
    }
    // Unclosed elements may report no start position. In that case point to
    // the missing closing tag at EOF, not to an unrelated first paragraph.
    const offset=e.place?.offset ?? e.place?.start?.offset ?? text.length
    problem(source,'SYNTAX',doc+offset,'请检查标签、表达式和括号是否完整')
  }
}

export function compile(body,phase='closed',committedLength=0,checkedLength=0) {
  if (typeof body!=='string' || !['open','closed','stopped'].includes(phase)) throw new TypeError('Invalid Live source')
  if (phase==='stopped') return null
  if (body.length>maxSource || new TextEncoder().encode(body).length>maxSource) {
    problem(body,'BUDGET',0,'片段不能超过 512 KiB')
  }
  const open=phase==='open'
  const ends=open ? checkpoints(body) : [body.length]
  if (!ends.length) return null
  const source=body.replace(/\r\n?/g,'\n')

  // Parsing is synchronous. Check between phases here and rely on the outer
  // Worker watchdog if a third-party parser itself fails to return.
  const deadline=performance.now()+1000
  function budget(at) {
    if (performance.now()>deadline) problem(source,'BUDGET',at,'编译超时，请简化片段')
  }
  let script
  for (const length of ends) {
    // The Worker verifies the source prefix before providing this watermark.
    // A partial tail should not repeatedly parse or lower the same program.
    if (open && (length<=checkedLength || length<=committedLength ||
        committedLength && !body.slice(committedLength,length).trim())) break
    const end=normalizedEnd(body,source,length)
    try {
      script ??= split(source,open,budget)
      if (!script || (open && end<=script.doc)) break
      budget(end)
      let tree=parse(source,script.doc,end,open,budget)
      budget(end)
      if (!tree) continue
      if (script.pairs && !usesPair(tree,script.pairs)) {
        // Do not publish a code-like paragraph that a later control could
        // turn into state. At EOF unpaired text keeps its Markdown meaning.
        if (open) continue
        script=prose()
        tree=parse(source,0,end,false,budget)
      }
      const result=lower(source,script,tree)
      budget(end)
      return {...result,length}
    } catch (e) {
      if (e instanceof RangeError) problem(source,'BUDGET',end,'嵌套过深，请拆分片段')
      if (!open || !(e instanceof SyntaxError) || !e.at || e.code==='BUDGET') throw e
      // The tail might still change. Recreate the mutable AST before trying
      // the previous checkpoint. Closing always validates the full source.
      script=null
    }
  }
  return null
}
