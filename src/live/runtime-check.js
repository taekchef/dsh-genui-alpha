import { checkProperties, choice, sourceProperty, key, segments } from './properties.js'
import { size } from '../shared/protocol.js'
import { iconNames, props, specs, inspectsItem, allowsChild, normalizeTextColor, continuousX } from './catalog.js'
import { localReference, normalizeSvg } from './svg.js'
import { axis,trackPoint } from './track.js'

// QuickJS is the guest. Validate its serialized output in the Worker before
// storing an action table, starting timers or forwarding anything to the page.
const number = Number.isFinite
const scalar = x => x === null || typeof x === 'string' || typeof x === 'boolean' || number(x)
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const fail = code => { throw Object.assign(new Error(code), {code}) }
const check = (ok,code='PROP') => { if (!ok) fail(code) }
const typedSet = (list,valid=key) => Array.isArray(list) && list.every(valid) && new Set(list).size === list.length
const pair = x => Array.isArray(x) && x.length === 2 && x.every(number)
const coordinate = n => number(n) && Math.abs(n)<=1e6
const nonnegative = n => coordinate(n) && n>=0
const boxes = new WeakMap()
// Only the current, validated tree can supply the value for a drop. Source
// node IDs are private to one answer. Neither coordinates nor a MIME payload
// can substitute for a source that has disappeared or become unavailable.
const sources=new WeakMap()
export const dragKey=node=>sources.get(node)
const within = (box,[x,y]) => x>=box[0] && y>=box[1] && x<=box[0]+box[2] && y<=box[1]+box[3]

// Validate the geometry before either side uses it. An arc can leave
// its box between two in-bounds endpoints, so check its extrema too.
function trackInput(t,v,editing=true) {
  return Array.isArray(t.value)?
    pair(v) && v.every((x,i)=>inRange(axis(t,i),x,true,editing)):
    inRange(t,v,true,editing)
}
function checkTrack(t,box) {
  const scale=s=>number(s.min) && number(s.max) && s.min<s.max &&
    (s.max-s.min)/s.step>=1 && (s.max-s.min)/s.step<=Number.MAX_SAFE_INTEGER
  check(record(t) && number(t.step) && t.step>0)
  const onPage=p=>pair(p) && p.every(coordinate) && within(box,p)
  if(Array.isArray(t.value)){
    check(pair(t.min) && pair(t.max) && scale(axis(t,0)) && scale(axis(t,1)) &&
      onPage(t.from) && onPage(t.to) && t.from.every((v,i)=>Math.abs(v-t.to[i])>=1e-9) &&
      Object.keys(t).length===6 && trackInput(t,t.value,false))
    return trackPoint(t)
  }
  check(scale(t) && trackInput(t,t.value,false))
  if(t.angles!==undefined){
    check(Object.keys(t).length===7 && pair(t.center) && t.center.every(coordinate) &&
      coordinate(t.radius) && t.radius>0 && pair(t.angles) && t.angles.every(coordinate))
    const [start,end]=t.angles
    check(start!==end)
    if(Math.abs(end-start)>360){
      // A swept circle touches four extrema regardless of turn count.
      const [x,y]=t.center,r=t.radius
      check(onPage([x-r,y-r]) && onPage([x+r,y+r]))
      return trackPoint(t)
    }
    for(let a=Math.ceil(Math.min(start,end)/90)*90;a<=Math.max(start,end);a+=90){
      check(onPage(trackPoint(t,t.min+(t.max-t.min)*(a-start)/(end-start))))
    }
    check(onPage(trackPoint(t,t.min)) && onPage(trackPoint(t,t.max)))
  }else{
    check(Object.keys(t).length===6 && onPage(t.from) && onPage(t.to) &&
      Math.hypot(t.to[0]-t.from[0],t.to[1]-t.from[1])>=1e-9)
  }
  return trackPoint(t)
}

// The trusted receiver records the enclosing box. It is not an authored prop,
// and a commit can never choose its own bounds or a different scene.
function registerDrag(node,box) {
  check(Array.isArray(box) && box.length===4 && box.every(coordinate) && box[2]>0 && box[3]>0)
  check(pair(node.p.at) && within(box,node.p.at))
  boxes.set(node,box)
}
export function checkLinks(n,scene,drags,disabled) {
  const {tag,p,links,drag,events}=n
  check(scene && record(links) && Object.keys(links).length>0)
  for (const [name,id] of Object.entries(links)) {
    check(['at','a','b'].includes(name) && (['point!','svgPoint!'].includes(props[tag][name]) || tag==='Group' && name==='at') && pair(p[name]))
    check(typeof id==='string' && /^d\d{1,9}$/.test(id) && p[name].every(coordinate))
    const ref=drags.get(id)
    // Another Scene may read the position. Only the single owning handle
    // can submit it and only within that handle's own coordinate system.
    if (ref) check(ref.point.every((v,i)=>v===p[name][i]))
    else drags.set(id,{point:p[name],handle:false})
  }
  if (drag === undefined) return
  check((tag==='Circle' || tag==='Ellipse' || tag==='Dot' || tag==='Group') && record(drag) && drag.id===links.at)
  check(typeof drag.label==='string' && drag.label.trim() && drag.label.length<=160)
  if (drag.origin!==undefined) check(pair(drag.origin) && drag.origin.every(coordinate))
  const ref=drags.get(drag.id)
  check(!ref.handle && (disabled || events.includes('onCommit')))
  registerDrag(n,scene.p.box)
  ref.handle=true
}
function inRange(p, value, slider, editing=true) {
  const min = p.min ?? (slider ? 0 : -Infinity)
  const max = p.max ?? (slider ? 100 : Infinity)
  const step = p.step ?? 1
  const ticks = (value - (p.min ?? 0)) / step
  return number(value) && value >= min && value <= max && number(step) && step > 0 &&
    Number.isFinite(ticks) && (!editing || Math.abs(ticks-Math.round(ticks)) < 1e-7)
}
function validInput(tag,p,value) {
  switch (tag) {
    case 'Checkbox': case 'Switch': case 'Disclosure': return typeof value === 'boolean'
    case 'Field': return typeof value === 'string' && value.length <= 4096
    case 'Slider': return inRange(p,value,true)
    case 'NumberField': return inRange(p,value,false)
    case 'RangeSlider': return pair(value) && value[0] <= value[1] && value.every(v=>inRange(p,v,true))
    case 'Select': {
      if (!Array.isArray(p.options)) return false
      const keys = new Set(p.options.filter(opt=>!opt.disabled).map(opt=>opt.value))
      if (!p.multiple) return choice(value) && keys.has(value)
      return typedSet(value,choice) && value.every(k=>keys.has(k))
    }
    default: return false
  }
}

const named = p => typeof p.label==='string' && !!p.label.trim() && p.label.length<=160
const pressGroup = p => named(p) &&
  (p.selected===undefined || typeof p.selected==='boolean') &&
  (p.disabled===undefined || typeof p.disabled==='boolean') &&
  (p.inspect===undefined || p.inspect?.pin===false) && p.binding===undefined

// Check the same interaction boundary on both sides of the Worker. Propagate
// it through passive wrappers, including Theme and expanded local components.
export function checkActions(n,disabled,inside) {
  const {tag,p,events}=n
  if (inside==='press') {
    check(allowsChild('Press',tag) && !events.length && !n.drag && !p.inspect,'CHILD')
  }
  check(!disabled || !events.length,'PROTOCOL')
  if (p.dropGroup!==undefined) {
    check(typeof p.dropGroup==='string' && /^[\p{L}\p{N}_-]{1,32}$/u.test(p.dropGroup))
    check(p.drag!==undefined || events.includes('onDrop') || disabled)
  }
  if (p.drag!==undefined || events.includes('onDrop')) {
    check((tag==='Box'||tag==='Surface'||tag==='Group') && pressGroup(p) && !p.inspect && p.selected===undefined && !n.drag)
    check(!events.length || events.length===1 && events[0]==='onDrop')
    check(!inside)
    if (p.drag!==undefined) {
      check(key(p.drag),'KEY')
      if (!disabled) sources.set(n,p.drag)
      else sources.delete(n)
    }
    // A layout zone may contain its own controls (or another zone). A
    // single SVG hit region must have exactly one gesture owner.
    return tag==='Group'?'button':inside
  }
  // A label can name a linked record without turning it into a second button.
  if (tag==='Group' && p.inspect && p.label!==undefined && !events.includes('onPress') && p.disabled===undefined) {
    check(named(p) && !n.drag && p.selected===undefined)
    const expected=p.inspect.pin?['seek','leave','pin','unpin']:['seek','leave']
    check(disabled || events.length===expected.length && expected.every(kind=>events.includes(kind)))
  } else if (tag==='Group' && (events.includes('onPress') || p.label!==undefined || p.selected!==undefined || p.disabled!==undefined)) {
    check(!inside && !n.drag && pressGroup(p))
    const expected=p.inspect?['onPress','seek','leave']:['onPress']
    check(disabled || events.length===expected.length && expected.every(kind=>events.includes(kind)))
    return 'button'
  }
  for (const kind of events) {
    if (kind==='onCommit' && n.drag) continue
    if (kind==='pin' || kind==='unpin') check(p.inspect?.pin===true,'PROTOCOL')
    else if (kind==='seek' || kind==='leave') check(p.inspect,'PROTOCOL')
    else check(['onChange','onPress','onCommit'].includes(kind) && Object.hasOwn(props[tag],kind),'PROTOCOL')
  }
  if (tag==='Press') {
    check(!inside,'CHILD')
    return 'press'
  }
  if (n.drag || inspectsItem(tag) && p.inspect) {
    check(inside!=='button')
    if (n.drag && tag==='Group') {
      check(!inside && p.inspect===undefined && (disabled || events.length===1 && events[0]==='onCommit'))
      return 'button'
    }
    return 'binding'
  }
  return inside
}

export function accepts(node,kind,value,nodes) {
  if (!node?.events?.includes(kind) || node.p.disabled || node.p.readOnly) return false
  const {p,tag} = node
  switch (kind) {
    case 'onDrop': {
      const from=nodes?.get(value)
      return value!==node.id && typeof value==='string' && dragKey(from)!==undefined && from.p.dropGroup===p.dropGroup
    }
    case 'onPress': return value == null && (tag === 'Press' || tag==='Group' && pressGroup(p))
    case 'onCommit':
      if (node.drag?.track) return boxes.has(node) && trackInput(node.drag.track,value)
      if (node.drag) return (tag==='Circle' || tag==='Ellipse' || tag==='Dot' || tag==='Group') && pair(value) && value.every(coordinate) &&
        boxes.has(node) && within(boxes.get(node),value)
      return (tag === 'Field' || tag === 'Slider') && validInput(tag,p,value)
    case 'onChange': return validInput(tag,p,value)
    case 'leave': return !!p.inspect && value == null
    case 'unpin': return !!p.inspect?.pin && value == null
    case 'seek': case 'pin':
      if (!p.inspect || !key(value) || kind === 'pin' && !p.inspect.pin) return false
      return inspectsItem(tag) ? p.inspect.item === value :
        Array.isArray(p.data) && p.data.some(row=>Object.hasOwn(row,p.inspect.key) && row[p.inspect.key] === value)
    default: return false
  }
}

// Short literal scales can use the existing width-aware radio group.
// Only the Worker expands shorthand. The host still requires typed options.
function normalizeChoices(p) {
  const items=p.options
  if (!Array.isArray(items) || !items.length || items.length>5000) return
  // Adding a description to one choice need not change the spelling of
  // every other item. Keep author-supplied choices (and their flags) intact.
  const plain=items.filter(choice)
  if (plain.length && plain.every(v=>typeof v===typeof plain[0])) {
    p.options=items.map(value=>choice(value)?{value,label:String(value)}:value)
    if (plain.length===items.length && p.presentation===undefined && !p.multiple && !p.searchable && items.length>=2 && items.length<=5)
      p.presentation='segments'
  }
  // A leading empty single-choice placeholder means unselected. It must never
  // survive as a choice that an input event can commit.
  const first=p.options[0]
  if (!p.multiple && items.length>1 && first?.value==='' && typeof first.label==='string' && first.label.trim() &&
      first.detail===undefined && (first.disabled===undefined || first.disabled===true)) {
    p.options=p.options.slice(1)
    if (p.value==='') p.value=null
  }
}

export function checkControl(tag,p) {
  if (tag==='Checkbox' && p.presentation!==undefined) check(p.presentation==='task')
  if (tag === 'Select') {
    check(Array.isArray(p.options) && p.options.length > 0 && p.options.length <= 5000)
    check(p.options.every(o=>record(o) && typeof o.label === 'string' &&
      (o.detail === undefined || typeof o.detail === 'string') &&
      (o.disabled === undefined || typeof o.disabled === 'boolean')) && typedSet(p.options.map(o=>o.value),choice))
    // Presentation and filtering are local view choices. Every shape
    // uses the same single value or array of enabled, distinct choices.
    if (!p.multiple) {
      if (p.value === null) return
      // A linked control can supply a value between presets. Displaying it
      // never grants permission to send it as a choice (see validInput).
      const match=p.options.find(o=>o.value===p.value)
      check(match ? !match.disabled : choice(p.value) && p.options.some(o=>!o.disabled && typeof o.value===typeof p.value))
      return
    }
  }
  if (tag === 'Field') check(!p.rows || p.rows === 1 || !p.type || p.type === 'text')
  if (tag === 'Slider' || tag === 'RangeSlider') check((p.min ?? 0) < (p.max ?? 100))
  // A position supplied by another input can be between ticks. Its exact
  // value remains in state. Only edits from these controls must be on a tick.
  if (tag==='Slider' || tag==='NumberField') {
    // Disabled scales have no events. Their readout can describe an
    // external value, but live edits still require inRange in validInput.
    if(p.disabled){
      const min=p.min??(tag==='Slider'?0:-Infinity),max=p.max??(tag==='Slider'?100:Infinity)
      check(min<=max)
      if(p.value<min||p.value>max)return
    }
    check(inRange(p,p.value,tag==='Slider',false))
    return
  }
  if (tag === 'Meter') {
    check((p.min ?? 0) < (p.max ?? 100) && (p.min ?? 0) <= p.value && p.value <= (p.max ?? 100))
    return
  }
  if (props[tag].onChange) check(validInput(tag,p,tag === 'Disclosure' ? p.open : p.value))
}

function checkData(tag,p,kids,source) {
  if (tag !== 'Table' && tag !== 'LineChart' && tag !== 'Plot') return
  const named = name => typeof name === 'string' && !!name.trim()
  // Sparse cells are gaps. A field absent from the entire nonempty input
  // is a broken reference. Numeric coordinates need a position on every row.
  function field(name,test,required=false) {
    check(named(name),'FIELD')
    let found = false
    for (const row of p.data) {
      if (!Object.hasOwn(row,name)) {
        check(!required,'FIELD')
        continue
      }
      found = true
      check(test(row[name]),'DATA')
    }
    check(found || !p.data.length,'FIELD')
  }
  if (tag === 'Table') {
    const names = p.columns.map(col=>typeof col === 'string' ? col : col.name)
    check(names.length && new Set(names).size === names.length,'DATA')
    for (const name of names) field(name,scalar)
    return
  }
  check([p.data,p.values,p.series].filter(x=>x !== undefined).length === 1,'DATA')
  for (const domain of [p.xDomain,p.yDomain]) {
    if (domain !== undefined) check(pair(domain) && domain[0] < domain[1] && number(domain[1]-domain[0]),'DATA')
  }
  const measure = v => v === null || number(v)
  const interval = kids.find(n=>n.tag === 'IntervalMark')
  if (interval) {
    // Spans and milestones share one categorical row axis. Their positions
    // all belong to the same quantitative scale, including reference rules.
    const {row}=interval.p
    check(p.data && !p.yDomain && (!p.y || p.y.length===1 && p.y[0]===row),'DATA')
    check(p.x===undefined || p.x===interval.p.start || kids.some(n=>n.tag==='DotMark' && (n.p.x??p.x)===p.x),'FIELD')
    check(p.data.length*kids.length<=50000,'BUDGET')
    field(row,x=>typeof x==='string',true)
    let lo=Infinity,hi=-Infinity,groups,format
    const include=v=>{if(number(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}}
    for(const {tag,p:layer} of kids){
      if(tag==='RuleX'){include(layer.value);continue}
      if(tag==='DotMark'){
        const x=layer.x??p.x??interval.p.end
        field(x,measure)
        for(const r of p.data)include(r[x])
        continue
      }
      const {start,end,rows,label}=layer
      check(tag==='IntervalMark' && layer.row===row,'DATA')
      if(layer.format){
        check(!format || layer.format===format,'DATA')
        format=layer.format
      }
      if(rows){
        check(!groups || rows.length===groups.length && rows.every((v,i)=>v===groups[i]),'DATA')
        groups=rows
      }
      field(start,number,true)
      field(end,number,true)
      if (label!==undefined) field(label,scalar)
      for(const r of p.data){
        check(r[start]<r[end],'DATA')
        include(r[start]);include(r[end])
      }
    }
    if(groups){
      const listed=new Set(groups)
      check(listed.size===groups.length && groups.every(key) && p.data.every(r=>listed.has(r[row])),'DATA')
    }
    if (p.xDomain===undefined) {
      // Only the Worker infers bounds. The host always receives a complete
      // scale, including while a filter has left no records to draw.
      check(source,'DATA')
      p.xDomain=p.data.length ? [lo,hi] : [0,1]
      check(number(p.xDomain[1]-p.xDomain[0]),'DATA')
    }
    return
  }
  // The renderer uses series names as row keys, legend keys and selectors.
  // Check uniqueness before it can overwrite a previous column.
  const names = p.data ? p.y : p.series?.map(s=>s.name)
  if (names) {
    check(names.length && names.length<=128 && names.every(named),'FIELD')
    check(new Set(names).size===names.length,'SERIES')
  }
  if (p.data) {
    check(names,'FIELD')
    const numeric = p.xType==='number' || p.xType==='time'
    field(p.x,numeric ? number : scalar,numeric)
    for (const name of names) field(name,measure)
  } else {
    check(p.inspect===undefined && p.x===undefined && p.y===undefined,'DATA')
  }
  const ordered = (lo,hi) => lo==null || hi==null || lo<=hi
  const continuous=continuousX(p.xType,kids.some(n=>n.tag==='BarMark'),p.x,p.data)
  for (const {tag,p:layer} of kids) {
    if (tag==='DotMark' && layer.x!==undefined)check(layer.x===p.x,'FIELD')
    if (tag==='RuleX'&&!continuous){
      // Quantitative coordinates can fall between samples. In ordinal
      // mode a rule must identify a single existing category.
      if(!p.data){
        const count=(p.values??p.series[0].values).length
        check(!count || Number.isInteger(layer.value) && layer.value>=1 && layer.value<=count,'DATA')
      }else if(p.data.length){
        check(p.data.filter(r=>Object.hasOwn(r,p.x)&&r[p.x]===layer.value).length===1,'FIELD')
      }
    }
    if (tag === 'AreaMark' && (layer.lower!==undefined || layer.upper!==undefined)) {
      const {lower,upper}=layer
      if (p.data) {
        field(lower,measure)
        field(upper,measure)
        check(p.data.every(r=>!Object.hasOwn(r,lower) || !Object.hasOwn(r,upper) || ordered(r[lower],r[upper])),'DATA')
      } else {
        const lo=p.series?.find(s=>s.name===lower),hi=p.series?.find(s=>s.name===upper)
        check(lo && hi,'FIELD')
        check(lo.values.every((v,i)=>ordered(v,hi.values[i])),'DATA')
      }
    }
  }
}

// Parse headers before the renderer can allocate pixels. No URL or SVG path.
function inspectImage(src) {
  const m = typeof src === 'string' && src.length <= 350000 && /^data:image\/(png|jpeg);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(src)
  check(m && !(m[2].length%4), 'ASSET')
  const file = atob(m[2])
  check(file.length <= 262144,'BUDGET')
  const word = i => file.charCodeAt(i)*256 + file.charCodeAt(i+1)
  const uint = i => word(i)*65536 + word(i+2)
  let width,height
  if (m[1] === 'png') {
    check(file.startsWith('\x89PNG\r\n\x1a\n') && uint(8) === 13 && file.slice(12,16) === 'IHDR','ASSET')
    width=uint(16); height=uint(20)
    let i=8, end=false
    while (i+12 <= file.length) {
      const type = file.slice(i+4,i+8)
      check(type !== 'acTL' && type !== 'fcTL' && type !== 'fdAT','ASSET')
      i += uint(i)+12
      if (type === 'IEND') { end=true; break }
    }
    check(end && i === file.length,'ASSET')
  } else {
    check(word(0) === 0xffd8 && word(file.length-2) === 0xffd9,'ASSET')
    let i=2
    while (i+9 < file.length && file.charCodeAt(i) === 255) {
      const marker=file.charCodeAt(i+1), length=word(i+2)
      check(length >= 2 && i+2+length <= file.length,'ASSET')
      if ([192,193,194].includes(marker)) {
        height=word(i+5); width=word(i+7)
        break
      }
      if (marker === 218) break
      i += length+2
    }
  }
  check(width > 0 && height > 0 && width*height <= 2000000,'ASSET')
  return {bytes:file.length, pixels:width*height}
}

// The Worker normalizes source aliases and verifies site ownership. The
// host accepts only the resulting canonical representation. Both traverse
// the same nodes, enforce the same structure and account for the same work.
export function verifyTree(tree,shares=[],placements,streaming=false) {
  return checkTree(tree,{shares,placements,streaming})
}

export function validateTree(tree) {
  return checkTree(tree).nodes
}

// Resolve references after all siblings are known, so source order is
// immaterial. Definitions can only borrow colour from a leaf gradient.
// No chains of use, recursive patterns or user-selected DOM targets.
function svgWork({defs,refs}) {
  let work=0
  function resolve(id) {
    const target=defs.get(id)
    if(!target)throw Object.assign(new Error('PROP'),{code:'PROP',missingDefinition:true})
    return target
  }
  for(const item of defs.values())for(const id of item.fills) {
    const target=resolve(id)
    check(target.tag==='LinearGradient'||target.tag==='RadialGradient')
    item.cost+=target.cost
  }
  for(const {ref,kind,count} of refs){
    const target=resolve(ref)
    check(kind==='paint' ?
      ['LinearGradient','RadialGradient','Pattern'].includes(target.tag) :
      kind==='use' ? target.tag==='SvgSymbol'||specs[target.tag].result==='geometry' : target.tag===kind)
    work+=target.cost*count
  }
  return work
}

function checkTree(tree,source) {
  const nodes = new Map(), resources = new Set(), names = new Set(), drags = new Map()
  let budget = 2048, events = 0, rows = 0, cells = 0, dataBytes = 0, bytes = 0, pixels = 0
  let hasField = false, options = 0, marks = 0
  function charge(records, count, width) {
    rows += count; cells += count*width
    dataBytes += new TextEncoder().encode(JSON.stringify(records)).length
    check(width <= 128 && rows <= 5000 && cells <= 50000 && dataBytes <= 1048576,'BUDGET')
  }
  function verify(n,hidden,depth,scene,inside,parent,transformed=false,definition) {
    check(--budget >= 0 && depth <= 48,'BUDGET')
    check(allowsChild(parent,n?.tag),'CHILD')
    if (typeof n === 'string' || number(n)) {
      if(definition)definition.cost+=String(n).length
      return 1
    }
    check(record(n),'CHILD')
    const {id,tag,p,k,events:actions} = n
    // Handle is a source form only, never a renderer component.
    check(tag!=='Handle','PROTOCOL')
    check(typeof id === 'string' && /^n\d{1,9}$/.test(id) && !nodes.has(id),'KEY')
    check(typeof tag==='string' && Object.hasOwn(props,tag) && record(p) && Array.isArray(k) && Array.isArray(actions),'PROTOCOL')
    const disabled=hidden || p.disabled || p.readOnly
    check((events+=actions.length)<=512,'BUDGET')
    const region=checkActions(n,disabled,inside)
    const geometry=specs[tag]?.family==='scene'
    if (source && (tag==='Scene' || geometry)) normalizeSvg(tag,p,props[tag],check)
    if (source) normalizeTextColor(tag,p,check)
    if (source && !geometry) for (const key of Object.keys(p)) p[key]=sourceProperty(tag,key,p[key])
    if (source && tag==='Select') normalizeChoices(p)
    if (tag==='Scene') scene={points:0,p,defs:new Map(),refs:[]}
    if (p.transform!==undefined) transformed=true
    // Pointer coordinates must be bounded independently of the rendered
    // content. Browser-measured artwork never supplies event authority.
    if(n.drag!==undefined)check(scene?.p.box!==undefined,'BOUNDS')
    if(n.drag?.track!==undefined) {
      check(scene && (tag==='Group'||tag==='Dot'))
      const point=checkTrack(n.drag.track,scene.p.box)
      if(source)p.at=point
      else check(pair(p.at)&&point.every((v,i)=>v===p.at[i]))
    }
    if (n.links!==undefined || n.drag!==undefined) checkLinks(n,transformed?null:scene,drags,disabled)
    // Definition artwork is inert, including children of a named group.
    const initialPoints=scene?.points
    if (geometry) {
      check(scene,'CHILD')
      if(parent==='Defs'){
        check(p.id!==undefined && !scene.defs.has(p.id),'KEY')
        definition={tag,fills:[],cost:0}
      }else check(p.id===undefined)
      if(definition)check(tag!=='SvgAnimate' && !n.drag && !n.links && !actions.length && !p.inspect &&
        p.label===undefined && p.drag===undefined && p.href===undefined)
      const points=tag==='Path'?segments(p.d):(tag==='Polyline'||tag==='Polygon')?p.points?.length:tag==='Line'?2:1
      scene.points+=points
      if(scene.points>8192) throw Object.assign(Error('视图的图形点数不符合 Live v1 规范'),{code:'BUDGET'})
      if(typeof p.href==='string')scene.refs.push({ref:p.href.slice(1),kind:tag==='TextPath'?'Path':'use',count:1})
      for(const key of ['fill','stroke','markerStart','markerMid','markerEnd','clipPath','mask']){
        const ref=localReference(p[key])
        if(!ref)continue
        if(definition){
          check((key==='fill'||key==='stroke') && definition.tag!=='ClipPath' && definition.tag!=='Marker')
          definition.fills.push(ref)
        }else{
          const kind=key==='clipPath'?'ClipPath':key==='mask'?'Mask':key.startsWith('marker')?'Marker':'paint'
          scene.refs.push({ref,kind,count:key==='markerMid'?points:1})
        }
      }
    }
    if (parent==='Plot') check(specs[tag]?.family==='plot','CHILD')
    if (tag==='Value') check(!k.length || k.length===1 &&
      (number(k[0]) || typeof k[0]==='string' && p.digits===undefined),'CHILD')
    if (p.share !== undefined) {
      check(!names.has(p.share) && (!source || source.shares.some(s=>s.start===n.site && s.name===p.share && s.tag===tag)),'SHARE')
      names.add(p.share)
    }
    // Only the source path can derive public keys from literal attributes.
    if (source) {
      delete n.transferKey
      if (p.dropGroup!==undefined) {
        const site=source.placements?.get(n.site)
        check(site && site.tag===tag && site.group===p.dropGroup)
        if(site.publicKey && dragKey(n)===site.publicKey)n.transferKey=site.publicKey
      }
      delete n.site
    } else {
      check(n.site===undefined && (n.transferKey===undefined || typeof n.transferKey==='string' &&
        n.transferKey.length<=128 && p.dropGroup!==undefined && n.transferKey===dragKey(n)))
    }
    if (tag === 'SvgTitle') check(k.every(c=>typeof c==='string' || number(c)),'CHILD')
    if (tag === 'Field') hasField = true
    if (tag === 'Icon') check(iconNames.includes(p.name),'ASSET')
    if (tag === 'Image' && !resources.has(p.asset)) {
      const cost=inspectImage(p.asset)
      resources.add(p.asset)
      pixels+=cost.pixels; bytes+=cost.bytes
      check(resources.size <= 16 && pixels <= 4000000 && bytes <= 1048576,'BUDGET')
    }
    checkProperties(tag,p,parent,disabled,actions)
    checkControl(tag,p)
    if (tag === 'Select') check((options+=p.options.length)<=5000,'BUDGET')
    if ('data' in p) {
      // checkProperties has already checked the cells and series shapes.
      const fields = new Set()
      for (const row of p.data) for (const field of Object.keys(row)) fields.add(field)
      charge(p.data,p.data.length,Math.max(fields.size,p.columns?.length ?? 0))
    }
    if (tag!=='SvgAnimate' && ('values' in p || 'series' in p)) {
      const series = 'values' in p ? [{name:'',values:p.values}] : p.series
      check(series.length && series.every(s=>s.values.length===series[0].values.length),'DATA')
      charge(series,series[0].values.length,series.length)
    }
    if (p.inspect !== undefined) {
      check(record(p.inspect) && typeof p.inspect.key === 'string' &&
        (inspectsItem(tag) ? key(p.inspect.item) : p.data && typedSet(p.data.map(r=>r[p.inspect.key]))),'KEY')
    }
    nodes.set(id,n)
    // Theme changes presentation, not the number or kinds of children.
    // Count concrete descendants during the bounded walk, even for nested
    // scopes or user components whose return type is unknown at compile time.
    const transparent=specs[tag]?.result==='transparent'
    let children=0
    for (const child of k) children+=verify(child,hidden || tag==='Disclosure' && !p.open,depth+1,
      scene,region,transparent?parent:tag,transformed || tag==='Group' && p.at!==undefined,definition)
    if (tag==='Split') check(children===2,'CHILD')
    if (tag==='Viewport') check(children===1,'CHILD')
    if (parent==='Defs') {
      definition.cost+=scene.points-initialPoints
      scene.defs.set(p.id,definition)
    }
    if(tag==='Scene')check((marks+=svgWork(scene))<=50000,'BUDGET')
    checkData(tag,p,k,source)
    if (tag==='Plot' || tag==='LineChart') {
      // Bound expanded work, not just the serialized size of the data.
      // A tiny list of layers can otherwise multiply into millions of marks.
      // An interval axis may include explicitly named empty rows. Rules
      // and grid lines are drawn on those rows as well.
      let length = p.data?.length ?? p.values?.length ?? p.series[0].values.length
      for(const m of k)if(m.tag==='IntervalMark' && m.p.rows)length=Math.max(length,m.p.rows.length)
      const series = p.y?.length ?? p.series?.length ?? 1
      marks += length * series * Math.max(k.length,1)
      check(marks<=50000,'BUDGET')
    }
    return transparent ? children : 1
  }
  check(Array.isArray(tree),'PROTOCOL')
  for (const n of tree) verify(n,false,1)
  // A line may use a point before its handle arrives. Until then send
  // only its validated coordinates, never a dangling interaction link.
  // Final programs still require every owner, including across scenes.
  if (source?.streaming && [...drags.values()].some(ref=>!ref.handle)) {
    for (const n of nodes.values()) if (n.links) {
      for (const [key,id] of Object.entries(n.links)) if (!drags.get(id).handle) delete n.links[key]
      if (!Object.keys(n.links).length) delete n.links
    }
  } else for (const ref of drags.values()) check(ref.handle)
  check(size(JSON.stringify(tree))<=2*1024*1024,'BUDGET')
  return {nodes,hasField}
}
