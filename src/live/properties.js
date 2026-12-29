import { iconNames, props, inspectsItem } from './catalog.js'
import { svgPaint, svgTransform } from './svg.js'
import { object } from '../shared/protocol.js'

const positiveInteger = n => Number.isSafeInteger(n) && n>0 && n<=4096
export const key = x=>Number.isSafeInteger(x) || typeof x === 'string' && !!x.trim()
// A choice can share a switch or a fractional reading without changing
// the narrower identity contract for records and transfers.
export const choice = x=>key(x) || typeof x==='boolean' || Number.isFinite(x) && !Number.isInteger(x)
const coord = x=>Number.isFinite(x) && Math.abs(x) <= 1e6
const tuple = (v,n)=>Array.isArray(v) && v.length === n && v.every(coord)
const oneOf = (v,options)=>typeof v === 'string' && options.split('|').includes(v)
const length = n=>coord(n) && n >= 0
const hex = v=>typeof v === 'string' && /^#[\da-f]{6}$/i.test(v)
const aligns = 'start|center|end|baseline|stretch'
const point = v=>tuple(v,2)
const numbers = v=>Array.isArray(v) && v.every(n=>n === null || Number.isFinite(n))
export function gridMinimum(value) {
  if (typeof value!=='string') return value
  const match=/^(\d+(?:\.\d+)?|\.\d+)(?:px)?$/.exec(value.trim())
  const n=match && Number(match[1])
  return property('positive',n) ? n : value
}
function expect(ok,field='数据') {
  if (!ok) throw Object.assign(Error('视图的'+field+'不符合 Live v1 规范'),{code:'PROP'})
}

// Validate SVG path data and charge each repeated argument group as a
// segment. Arc flags are single digits, even with no separators (e.g. 0110).
export function segments(path) {
  expect(typeof path === 'string' && /^\s*[Mm]/.test(path),'路径')
  const arity = {M:2,L:2,H:1,V:1,Q:4,T:2,C:6,S:4,A:7,Z:0}
  const token = /([MLHVQTCSAZ])|([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)|(,)|\s+/iy
  let op, left=0, count=0, comma=false, index=0
  while (index<path.length) {
    const flag=op==='A' && (left===4 || left===3)
    if (flag && (path[index]==='0' || path[index]==='1')) {
      token.lastIndex=++index
      left--
      comma=false
      continue
    }
    const m = token.exec(path)
    expect(m,'路径')
    index = token.lastIndex
    if (m[1]) {
      expect(!left && !comma,'路径')
      op = m[1].toUpperCase()
      left = arity[op]
      count++
    } else if (m[2]) {
      expect(!flag && arity[op] && coord(Number(m[2])),'坐标')
      if (!left) {count++;left=arity[op]}
      if (op==='A' && left>=6) expect(Number(m[2])>=0,'圆弧半径')
      left--
      comma=false
    } else if (m[3]) {
      expect(arity[op] && !comma && left<arity[op],'路径')
      comma=true
    }
    expect(count<=8192,'路径长度')
  }
  expect(!left && !comma,'路径')
  return count
}

function property(type,v) {
  switch(type) {
    case 'Key': return key(v)
    case 'pathData': return typeof v==='string' // segments() checks syntax and bounds.
    case 'number': return Number.isFinite(v)
    case 'positive': return length(v) && v>0
    case 'nonnegative': return length(v)
    case 'positiveInteger': return positiveInteger(v)
    case 'task': case 'none': return v===type
    case 'boolean': case 'string': return typeof v === type
    case 'ianaZone': return typeof v==='string' && v.length<128
    case 'int(0..20)': return Number.isInteger(v) && v>=0 && v<=20
    case 'int(1..6)': return Number.isInteger(v) && v>=1 && v<=6
    case 'staticName': return typeof v==='string' && /^[\p{L}\p{N}_-]{1,32}$/u.test(v) &&
      !['constructor','prototype','__proto__'].includes(v)
    case 'textSize': return oneOf(v,'caption|body|title|display') || length(v) && v>0
    case 'textTone': return oneOf(v,'body|muted|accent|danger')
    case 'rowAlign': return oneOf(v,aligns)
    case 'space': case 'radius': return oneOf(v,'xs|sm|md|lg') || length(v)
    case 'accent': return oneOf(v,'blue|indigo|amber|teal|rose') || hex(v)
    case 'paint': return oneOf(v,'body|muted|accent|danger|surface|none') || hex(v)
    case 'iconName': return iconNames.includes(v)
    case 'ImageRef': return typeof v==='string' && /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)
    case 'svgPaint': return svgPaint(v)
    case 'svgTransform': return tuple(v,6) || svgTransform(v)
    case 'coordinate': return coord(v)
    case 'textOffset': return coord(v) || typeof v==='string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)em$/.test(v) && coord(Number(v.slice(0,-2)))
    case 'alpha': return length(v) && v<=1
    case 'dasharray': return v==='none' || Array.isArray(v) && v.length>0 && v.length<=128 && v.every(length)
    case 'fontWeight': return oneOf(v,'normal|bold|lighter|bolder') || coord(v) && v>=1 && v<=1000
    case 'point': return point(v)
    case 'point[]': return Array.isArray(v) && v.length<=8192 && v.every(point)
    case '[positive,positive]': return point(v) && v[0]>0 && v[1]>0
    case '[nonnegative,nonnegative]': return point(v) && v[0]>=0 && v[1]>=0
    case '[number,number,positive,positive]': return tuple(v,4) && v[2]>0 && v[3]>0
    case '[number,number]': return Array.isArray(v) && v.length===2 && v.every(Number.isFinite) && v[0]<=v[1]
    case 'records': return Array.isArray(v) && v.length<=5000 && v.every(row=>object(row) &&
      Object.values(row).every(x=>x===null||['string','boolean'].includes(typeof x)||Number.isFinite(x)))
    case 'column[]': return Array.isArray(v) && v.length<=128 && v.every(c=>typeof c==='string' ||
      object(c) && typeof c.name==='string' && (c.unit===undefined||typeof c.unit==='string'))
    case 'string[]': return Array.isArray(v) && v.length<=5000 && v.every(s=>typeof s==='string')
    case 'series[]': return Array.isArray(v) && v.length<=128 && v.every(s=>object(s)&&typeof s.name==='string'&&numbers(s.values))
    case '(number|null)[]': case '(number)=>boolean': return numbers(v)
    case 'Choice|null or Choice[]': return v===null || choice(v) || Array.isArray(v) && v.every(choice)
    case '{value:Choice,label:string,detail?:string,disabled?:boolean}[]':
      return Array.isArray(v) && v.length<=5000 && v.every(o=>object(o)&&choice(o.value)&&typeof o.label==='string'&&
        (o.detail===undefined||typeof o.detail==='string')&&(o.disabled===undefined||typeof o.disabled==='boolean'))
    default: return type.includes('|') && oneOf(v,type)
  }
}

// All incoming props are checked against the same normalized schema. Only
// the VM-side entry point may translate an author's shorthand first.
export function checkProperties(tag,p,parent,disabled,events) {
  const schema=props[tag]
  for (const [name,v] of Object.entries(p)) {
    if (name==='layout') {
      expect(parent==='Row' && object(v) && Object.entries(v).every(([k,x])=>k==='alignSelf'?oneOf(x,aligns):['grow','shrink'].includes(k)&&length(x)),'行内布局')
    } else if (name==='inspect') {
      expect(object(v) && typeof v.key==='string' && typeof v.pin==='boolean' &&
        (inspectsItem(tag) ? key(v.item) : ['Table','Plot','LineChart'].includes(tag) && v.item===undefined) &&
        [v.current,v.display,v.pinned].every(x=>x==null||key(x)),'查值关系')
    } else {
      expect(Object.hasOwn(schema,name) && !name.startsWith('on') && property(schema[name].replace(/!$/,''),v),tag+'.'+name)
    }
  }
  for (const [name,type] of Object.entries(schema)) {
    if (type.endsWith('!')) expect(name.startsWith('on') ? disabled || events.includes(name) : Object.hasOwn(p,name),tag+'.'+name)
  }
}
