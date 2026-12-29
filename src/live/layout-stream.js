import {specs} from './catalog.js'
import {sourceProperty} from './properties.js'
import {svgTags} from './svg.js'

export const sourceTag=name=>Object.hasOwn(svgTags,name)?svgTags[name]:name

// Only the parser's literal formatting space and empty comment expressions.
// An explicit {" "} is content, even if it later fails a slot constraint.
export function formatting(c){
  if(c.type==='text'||c.type==='JSXText'){
    // A character reference such as &#32; deliberately encodes a space.
    const size=c.position ? c.position.end?.offset-c.position.start.offset : c.end-c.start
    return size===c.value.length && /^[ \t\n\r]*$/.test(c.value)
  }
  return c.type==='JSXExpressionContainer' && c.expression.type==='JSXEmptyExpression' ||
    (c.type==='mdxFlowExpression'||c.type==='mdxTextExpression') && c.data?.estree?.body.length===0
}

// Match the layout after Markdown paragraphs and transparent scopes disappear.
// Never evaluate author code or guess how many cells a local component returns.
function cells(node){
  return node.children.flatMap(c=>{
    if(formatting(c))return []
    if(c.type==='paragraph')return cells(c)
    if(c.attributes?.some(a=>!a.name || a.name==='layout'))return [null]
    if(c.name===null || specs[c.name]?.result==='transparent'){
      // JSX supplied as a prop is not part of the parser's child list.
      return c.attributes?.some(a=>a.name==='children') ? [null] : cells(c)
    }
    return [c]
  })
}

function prop(node,key,fallback){
  const attr=node.attributes.find(a=>a.name===key)
  if(!attr)return fallback
  if(attr.value===null)return true
  if(typeof attr.value==='string')return attr.value
  const expr=attr.value.data?.estree?.body[0]?.expression
  // A dynamic expression must not take the absent attribute's default.
  return expr?.type==='Literal' ? expr.value : null
}

// Grid chooses a different track minimum for labels and a flex layout for
// readings. Require an item which rules those modes out even after an append.
const result=c=>specs[sourceTag(c?.name)]?.result
const isCell=c=>result(c)==='block' || result(c)==='inline'
function ordinary(cell,min){
  if(!cell)return false
  if(cell.name==='Box' || cell.name==='Surface')return cells(cell).some(c=>ordinary(c,min))
  if(cell.name==='Stack')return cells(cell).some(c=>isCell(c) && !['Text','Value'].includes(c.name))
  return result(cell)==='block' || min && result(cell)==='inline' && cell.name!=='Value'
}

export function acceptsLayout(node){
  if(!['Row','Grid','Viewport'].includes(node.name))return false
  if(node.attributes.some(a=>!a.name))return false
  const items=cells(node)
  if(node.name==='Viewport')return items.length===1 && sourceTag(items[0]?.name)==='Scene'
  if(node.name==='Row'){
    // A growing item, a centered line or a possible label column can move
    // when another item arrives. A wrapping line of natural controls cannot.
    const first=items[0]?.name
    const compact=c=>['Press','Switch','Checkbox'].includes(c?.name)
    return compact(items[0]) &&
      prop(node,'align',first==='Press'?'start':undefined)==='start' &&
      prop(node,'justify','start')==='start' && prop(node,'wrap',true)===true &&
      prop(node,'distribute','natural')==='natural' &&
      items.every(c=>compact(c) || result(c)==='inline' && c.name!=='Meter')
  }
  const columns=sourceProperty('Grid','columns',prop(node,'columns'))
  const min=sourceProperty('Grid','min',prop(node,'min'))
  return Number.isSafeInteger(columns) && columns>0 && (min===undefined || Number.isFinite(min) && min>0) &&
    items.every(isCell) && items.some(c=>ordinary(c,min!==undefined))
}
