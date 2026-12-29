// The renderer is the only layer that creates elements. Never send a guest
// object to h() or spread model attributes onto a DOM or SVG node.
import {h, render, Fragment} from 'preact'
import {useState} from 'preact/hooks'
import {inlineTag, props, specs} from '../catalog.js'
import * as layout from './layout.jsx'
import * as scene from './scene.jsx'
import * as controls from './controls.jsx'
import {Icon} from './icons.jsx'
import {Formula} from './math.jsx'
import {Viewport} from './viewport.jsx'
import {installTransfer,transferAttrs} from './transfer.js'
import {motion} from './motion.js'
import transfers from './transfer.css'
import transitions from './motion.css'
import {Table, Plot, LineChart} from './data.jsx'
import base from './base.css'
import kit from './kit.css'
import inputs from './inputs.css'
import editing from './editing.css'
import interval from './interval.css'
import layers from './layers.css'

export const css = [base,kit,inputs,editing,interval,layers,transfers,transitions].join('\n')

const components = {
  Formula,
  MarkdownTable:({children:[head,...rows]})=><div class="table-scroll" data-tall="">
    <table><thead>{head}</thead><tbody>{rows}</tbody></table>
  </div>,
  MarkdownRow:({children})=><tr>{children}</tr>,
  MarkdownCell:({children,align,header})=>h(header?'th':'td',{scope:header?'col':undefined,style:{textAlign:align}},
    <span class="cell-text">{children}</span>),
  ...layout, ...scene, ...controls, Icon, Viewport, Table, Plot, LineChart, Fragment,
  Bold:({children})=><strong>{children}</strong>,
  Emphasis:({children})=><em>{children}</em>,
  Code:({children})=><code>{children}</code>,
  Break:()=><br/>,
  List:({ordered,start,children})=>ordered?<ol start={start}>{children}</ol>:<ul>{children}</ul>,
  Item:({children})=><li>{children}</li>,
  Quote:({children})=><blockquote class="flow">{children}</blockquote>,
  Rule:()=><hr/>,
  CodeBlock:({children})=><pre><code>{children}</code></pre>
}

// A local edit survives any earlier frame in transit, including a frame
// acknowledging an older input from this same control.
function Editor({component,fields,through,change,children}) {
  const [draft,edit]=useState(null)
  const active=draft && draft.seq>through && !fields.disabled && !fields.readOnly
  function onChange(value) {
    const seq=change(value)
    if(Number.isSafeInteger(seq))edit({seq,value})
  }
  const prop=component===controls.Disclosure?'open':'value'
  return h(component,{...fields, onChange, [prop]:active?draft.value:fields[prop]},children)
}

function relation(a,send) {
  return {
    key:a.key, item:a.item, current:a.display, pinned:a.pinned, pin:a.pin,
    hover:a.status==='preview'?a.current:null,
    point:key=>key==null?send('leave'):send('seek',key),
    leave:()=>send('leave'),
    toggle:key=>a.pin===false?send('seek',key):a.pinned===key?send('unpin'):send('pin',key),
    clear:()=>send(a.pin===false?'leave':'unpin')
  }
}

const inline=n=>typeof n!=='object'||inlineTag(n.tag)
const hasPress=n=>n?.tag==='Press' || n?.k?.some(hasPress)

// A local component is already expanded. Look through color scopes when
// matching labels, without changing the actual tree, order or tab stops.
const cells=n=>n.tag==='Theme'?n.k.flatMap(cells):[n]
// Match the browser's flex/grid items. Formatting between two elements
// takes no cell, but the same space must survive in a running sentence.
const itemsOf=children=>children.flatMap(cells).filter(n=>typeof n!=='string'||!/^[ \t\r\n]*$/.test(n))
const startsReading=items=>items[0]?.tag==='Text' && items[1]?.tag==='Value' && !items[1].p.label
const reading=items=>(items.length===2 || items.length===3 && items[2].tag==='Text') && startsReading(items)
const panel=n=>n.tag==='Box'||n.tag==='Surface'
// A punctuation-only suffix belongs to the surrounding sentence. Never
// reparent a live button when an appended value looks like a reading.
const implicitReading=items=>reading(items) && !items.some(hasPress) &&
  !items[2]?.k.flatMap(cells).every(x=>typeof x==='string' && /^[\s\p{P}]*$/u.test(x))
// A direction or a status may replace a number among parallel readings.
// Avoid guessing from the words, or treating rich inline content as a label.
const plainText=n=>n.tag==='Text' && n.k.flatMap(cells).every(c=>typeof c!=='object')
function mixedReadings(items,labels){
  const kind=items[0]?.tag
  if(items.length<2 || !['Stack','Row'].includes(kind) || items.some(n=>n.tag!==kind || n.p.layout))return false
  const groups=items.map(n=>itemsOf(n.k))
  if(!groups.some(reading) || !groups.every(g=>reading(g)||
    (g.length===2 || g.length===3) && g.every(plainText)))return false
  for(const [label,value,detail] of groups){
    if(value.tag!=='Text')continue
    labels.set(label,'metric')
    labels.set(value,'peer')
    if(detail)labels.set(detail,'detail')
  }
  return kind==='Stack'
}
function gridContent(children,min,labels){
  const items=itemsOf(children)
  if(mixedReadings(items,labels))return 'readings'
  const inner=items.map(n=>{
    if(!panel(n))return n
    const content=itemsOf(n.k)
    return content.length===1?content[0]:n
  })
  // Explicit minima can reserve slots before later cells arrive.
  if(inner.length && inner.every((n,i)=>n.tag==='Value'||n.tag==='Stack' && reading(itemsOf(n.k))||
      min==null && n===items[i] && panel(n) && implicitReading(itemsOf(n.k))))
    return items.some(panel)?'panels':'readings'
  if(inner.every(inline))return 'labels'
}
function rowDefaults(children,fields,labels){
  const items=itemsOf(children)
  if(items.length===2 && reading(items) && plainText(items[0]))labels.set(items[0],'metric')
  const peers=mixedReadings(items,labels)
  // A later, taller item must not pull an already usable action downward.
  if(items[0]?.tag==='Press' && !items[0].p.layout && fields.wrap!==false &&
     fields.distribute!=='equal' && (!fields.justify || fields.justify==='start'))fields.align??='start'
  if(fields.distribute || fields.justify || fields.wrap!=null)return
  if(fields.align==null && items.length>1 && (peers || items.every(n=>
    n.tag==='Stack' && !n.p.layout && reading(itemsOf(n.k)) ||
    n.tag==='Value' && !n.p.layout && n.p.label)))fields.metrics=true
  if(items.length!==2 || !items.some(n=>n.tag==='Text'))return
  if(items.some(n=>n.tag==='Icon') && !items.some(n=>n.p?.layout)){
    // Let the text wrap inside its box, keeping the icon on the first line.
    fields.iconLabel=true
    fields.wrap=false
    fields.gap??='sm'
    fields.align??='baseline'
  }else if(items.some(n=>n.tag==='Value'))fields.align??='baseline'
}
function markLabels(children,labels){
  const items=itemsOf(children)
  if(labels.get(items[1])==='peer')return true
  if(reading(items)){
    labels.set(items[0],'metric')
    if(items[2])labels.set(items[2],'detail')
    return true
  }
  // A paragraph or control after a reading does not make its label a title.
  if(startsReading(items) && plainText(items[0]))labels.set(items[0],'metric')
  // A following row may still be arriving. Reserve the same column from
  // the first row so already usable buttons never move to make room.
  for(const item of items){
    const row=item.tag==='Row' && item.p.justify==null && item.p.distribute==null && item.p.wrap!==false
      ?itemsOf(item.k):[]
    if(row.length>1 && row[0].tag==='Text' && !row[0].p.layout &&
      row.slice(1).every(child=>child.tag==='Press' && !child.p.layout))labels.set(row[0],'action')
  }
}

// Only a preceding heading introduces a section. Nesting layout containers
// (or applying a Theme) by itself must not make any title smaller.
function outline(children,levels,parent=1,parallel=false){
  let section=parent
  for(const n of itemsOf(children)){
    if(n.tag==='Heading'){
      const level=n.p.level??Math.min(parent+1,6)
      if(!n.p.level && level>2)levels.set(n,level)
      if(!parallel)section=level
    }else if(panel(n)||n.tag==='Stack')outline(n.k,levels,section)
    else if(n.tag==='Row'||n.tag==='Grid'||n.tag==='Split')outline(n.k,levels,section,true)
  }
}

export function mount(root, send, preview, pick) {
  const checkTransfer=installTransfer(root,send,pick)
  const paint=motion(root)
  function display(frame){
    const labels=new Map(),levels=new Map()
    outline(frame.tree,levels)
    function flow(nodes,context='flow') {
      const standalone=context!=='flow'
      const out=[]
      let group=[],last
      function flush(){
        if(!group.length)return
        if(group.length===1 && group[0].tag==='Theme')out.push(node(group[0],context))
        else out.push(<layout.Paragraph key={group[0]?.id??out.length}>{group.map(child=>node(child,'inline'))}</layout.Paragraph>)
        group=[]
        last=undefined
      }
      for(const n of nodes){
        const parts=cells(n),first=parts[0]
        // A scope can grow from a single inline child to a block. Keep its
        // own flow around a button so later siblings cannot reparent it.
        if(parts.every(inline) && !(n.tag==='Theme' && hasPress(n))){
          if(standalone && (first?.tag==='Press' || first?.tag==='Text' && last?.tag==='Text'))flush()
          group.push(n)
          last=parts.at(-1)??last
          if(standalone && first?.tag==='Press')flush()
        }
        else{flush();out.push(node(n,context))}
      }
      flush()
      return out
    }
    function node(n,parent,inPress=false) {
      if(typeof n==='string'||typeof n==='number')return n
      const {id,tag,p,k,events}=n
      if(!Object.hasOwn(props,tag))throw Error('Unknown component')
      // Layer descriptors are read by Plot, never mounted directly.
      const fields={}
      if(tag==='Stack')fields.metric=markLabels(k,labels)
      if(tag==='Heading')fields.sublevel=levels.get(n)
      if(tag==='Text')fields.labelRole=labels.get(n)
      for(const name of Object.keys(props[tag])){
        if(!Object.hasOwn(p,name)||name.startsWith('on')||name==='inspect'||name==='binding'||name==='share')continue
        fields[name]=p[name]
      }
      if(specs[tag]?.family==='plot')return {tag,fields}
      const component=components[tag]
      function dispatch(kind,value){
        if(p.disabled||p.readOnly||!events.includes(kind))return
        return send({target:id,kind,value})
      }
      if(p.inspect && events.includes('seek'))fields.inspect=relation(p.inspect,dispatch)
      if(events.includes('onCommit'))fields.onCommit=value=>dispatch('onCommit',value)
      if(events.includes('onPress'))fields.onPress=()=>dispatch('onPress')
      if(p.drag!==undefined || events.includes('onDrop') || p.label && (tag==='Box'||tag==='Surface'))
        fields.transfer=transferAttrs(id,p,events)
      if(specs[tag]?.family==='scene'||tag==='Theme'&&parent==='geometry'){
        return {id,tag,fields,links:n.links,drag:n.drag,children:k.map(c=>node(c,'geometry'))}
      }
      if(tag==='Scene')Object.assign(fields,{through:frame.throughSeq,project:preview,invalidated:frame.invalidated,previewing:frame.preview})
      if(tag==='Grid')fields.content=gridContent(k,p.min,labels)
      if(tag==='Row')rowDefaults(k,fields,labels)
      if(tag==='Slider'||tag==='Switch')fields.liveId=id
      // Box/Surface group inline text like a document. When they supply a
      // gap themselves, transparent scopes must not add paragraph margins.
      // A card in a grid can be a reading without an extra Stack. Keep
      // mixed prose, explicit rows and sentences inside Text inline.
      const implicit=parent==='grid' && panel(n) && implicitReading(itemsOf(k))
      if(implicit)markLabels(k,labels)
      const context=tag==='Theme'?parent:implicit?'stack':
        tag==='Row'?(p.distribute==='equal'?'equal':'row'):
        tag==='Box'||tag==='Surface'?(p.gap==null?'standalone':'groupedStack'):
        tag==='Disclosure'||tag==='Quote'?'standalone':
        tag==='Grid'||tag==='Split'?'grid':tag==='Stack'?'stack':undefined
      if(tag==='Theme')fields.context=context==='groupedStack'?'stack':context
      // Keep the button's layout in phrasing content, even through themes.
      if(inPress && (tag==='Stack'||tag==='Row'||tag==='Theme'))fields.inline=true
      const passive=inPress || tag==='Press'
      const children=tag==='Value'?k[0]:
        tag==='Scene'?k.map(c=>node(c,'geometry')):
        context==='standalone'||context==='flow'||context==='groupedStack'?flow(k,context):
        k.map(child=>(context==='row'||context==='equal')&&child.p?.layout?
          <layout.RowItem key={child.id} inline={passive} layout={child.p.layout}>{node(child,'row-item',passive)}</layout.RowItem>:node(child,context,passive))
      if(implicit)return h(component,{...fields,key:id},<layout.Stack metric gap={p.gap}>{children}</layout.Stack>)
      return Object.hasOwn(controls,tag)&&tag!=='Press'?
        <Editor key={id} component={component} fields={fields} through={frame.throughSeq}
          change={value=>dispatch('onChange',value)}>{children}</Editor>:
        h(component,{...fields,key:id},children)
    }
    const content=<div class="content"><div class="live flow">{flow(frame.tree)}</div></div>
    paint(frame,()=>render(content,root))
    checkTransfer(frame.preview?[]:frame.invalidated)
  }
  display.offer=checkTransfer.offer
  return display
}
