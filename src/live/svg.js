// Only these SVG spellings lower to Live geometry. No user-supplied tag,
// attribute name or event handler is passed through to the browser.
export const svgTags={svg:'Scene',g:'Group',line:'Line',polyline:'Polyline',polygon:'Polygon',rect:'Rect',circle:'Circle',ellipse:'Ellipse',path:'Path',text:'Label'}
export const presentation={
  fill:'svgPaint', stroke:'svgPaint', opacity:'alpha', fillOpacity:'alpha', strokeOpacity:'alpha',
  fillRule:'nonzero|evenodd', strokeWidth:'nonnegative', strokeLinecap:'butt|round|square',
  strokeLinejoin:'miter|round|bevel', strokeDasharray:'dasharray', strokeDashoffset:'coordinate',
  color:'svgPaint', vectorEffect:'none|non-scaling-stroke', transform:'svgTransform', pointerEvents:'none'
}
export const lettering={
  fontSize:'positive', fontWeight:'fontWeight', textAnchor:'start|middle|end',
  dominantBaseline:'auto|middle|central|hanging|alphabetic|text-before-edge|text-after-edge|ideographic|mathematical'
}
export const textPosition={dx:'textOffset',dy:'textOffset'}
export const svgAttributes=Object.keys({...presentation,...lettering,...textPosition}).map(
  name=>[name,name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())])
const aliases=Object.fromEntries(svgAttributes.filter(([k,s])=>k!==s).map(([k,s])=>[s,k]))
const coordinates={
  Line:{a:['x1','y1'],b:['x2','y2']},Circle:{at:['cx','cy']},Ellipse:{at:['cx','cy']},Dot:{at:['cx','cy']},
  Label:{at:['x','y']},Rect:{at:['x','y'],size:['width','height']}
}
const number=v=>typeof v==='string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()) ? Number(v) : v
// Bare values and px have the same meaning in SVG user space. Attribute
// normalization must not make units legal in viewBox or transform matrices.
function length(v){
  if(typeof v!=='string')return v
  const n=number(v.trim().replace(/px$/i,''))
  return typeof n==='number'?n:v
}
function list(text,limit,parse=number) {
  if (text.length>limit*64 || /,\s*,/.test(text)) return []
  const parts=text.trim().split(/[,\s]+/,limit+1)
  return parts.length>limit ? [] : parts.map(parse)
}

// Used both for static names and for evaluated data (including spreads).
// Keep point tuples intact for useDrag. Reject conflicting alternate spellings.
export function normalizeSvg(tag,p,schema,check,nativeOrigin=true) {
  function rename(source,target) {
    if (!Object.hasOwn(p,source)) return
    check(!Object.hasOwn(p,target))
    p[target]=p[source]
    delete p[source]
  }
  if (tag==='Scene') {
    // A copied SVG often declares its namespace. Accept only the SVG
    // namespace, and never forward namespace declarations to the renderer.
    if('xmlns' in p){
      check(p.xmlns==='http://www.w3.org/2000/svg')
      delete p.xmlns
    }
    rename('viewBox','box')
    rename('aria-label','alt')
    if (typeof p.box==='string') p.box=list(p.box,4)
    return
  }
  const centered=tag==='Label' && 'at' in p
  // A circle or label at the local origin is especially common inside a
  // translated group. Drag bindings still check their anchor separately.
  const native=nativeOrigin && (tag==='Circle'||tag==='Ellipse'||tag==='Label') || tag==='Rect' && 'height' in p ||
    tag==='Line' && ['x1','x2','y1','y2'].some(k=>k in p)
  for (const [key,[x,y]] of Object.entries(coordinates[tag]??{})) {
    // Legacy Rect size={...} width={...} uses width for the outline.
    if (key==='size') {
      if (!('height' in p)) continue
      check('width' in p)
    }
    if (!(x in p || y in p)) {
      if (native && !(key in p)) p[key]=[0,0]
      continue
    }
    check(!(key in p))
    p[key]=[x in p?length(p[x]):0,y in p?length(p[y]):0]
    delete p[x]
    delete p[y]
  }
  rename('width','strokeWidth')
  rename('anchor','textAnchor')
  for (const k of Object.keys(p)) {
    const key=Object.hasOwn(aliases,k) ? aliases[k] : k
    if (key!==k) rename(k,key)
    if (typeof p[key]!=='string') continue
    switch (schema[key]) {
      case 'textOffset': case 'coordinate': case 'positive!': case 'positive': case 'nonnegative!': case 'nonnegative':
        p[key]=length(p[key])
        break
      case 'alpha': case 'fontWeight':
        p[key]=number(p[key])
        break
      case 'dasharray':
        if (p[key]!=='none') p[key]=list(p[key],128,length)
        break
      case 'point[]!': {
        const flat=list(p[key],16384)
        check(flat.length>0 && flat.length%2===0)
        p[key]=Array.from({length:flat.length/2},(_,i)=>[flat[2*i],flat[2*i+1]])
        break
      }
    }
  }
  // Label(at) centers on its point. SVG x/y uses the inherited text anchor
  // (initially "start"), so adjacent text can start exactly at x.
  if (centered && !('textAnchor' in p)) p.textAnchor='middle'
}

// A pair of literal colors, never arbitrary CSS functions, variables or paint servers.
const literal=/#[a-f\d]{3,4}|#[a-f\d]{6}|#[a-f\d]{8}|[a-z]{1,24}|(?:rgb|hsl)a?\([\d.,% +/\-]+\)/
const color='(?:'+literal.source+')'
const paint=new RegExp('^(?:'+color+'|light-dark\\(\\s*'+color+'\\s*,\\s*'+color+'\\s*\\))$','i')
export const svgPaint=v=>typeof v==='string' && v.length<=96 && paint.test(v)

// Numeric SVG transforms only. Let the browser perform the matrix operations.
export function svgTransform(value) {
  if (typeof value!=='string' || !value.trim() || value.length>512) return false
  const sizes={matrix:[6],translate:[1,2],scale:[1,2],rotate:[1,3],skewX:[1],skewY:[1]}
  const fn=/\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)\s*/y
  while (fn.lastIndex<value.length) {
    const m=fn.exec(value)
    if (!m) return false
    const args=list(m[2],6)
    if (!sizes[m[1]].includes(args.length) || args.some(n=>!Number.isFinite(n)||Math.abs(n)>1e6)) return false
    if (value[fn.lastIndex]===',') {
      fn.lastIndex++
      if (fn.lastIndex===value.length) return false
    }
  }
  return true
}
