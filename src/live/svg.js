// Only these SVG spellings lower to Live geometry. No user-supplied tag,
// attribute name or event handler is passed through to the browser.
export const svgTags={
  title:'SvgTitle',animate:'SvgAnimate',
  svg:'Scene',g:'Group',line:'Line',polyline:'Polyline',polygon:'Polygon',rect:'Rect',circle:'Circle',ellipse:'Ellipse',path:'Path',text:'Label',
  defs:'Defs',linearGradient:'LinearGradient',radialGradient:'RadialGradient',stop:'Stop',marker:'Marker',clipPath:'ClipPath',
  mask:'Mask',pattern:'Pattern',symbol:'SvgSymbol',use:'SvgUse',tspan:'TSpan',textPath:'TextPath'
}
export const presentation={
  fill:'svgFill', stroke:'svgFill', opacity:'alpha', fillOpacity:'alpha', strokeOpacity:'alpha',
  fillRule:'nonzero|evenodd', strokeWidth:'nonnegative', strokeLinecap:'butt|round|square',
  strokeLinejoin:'miter|round|bevel', strokeDasharray:'dasharray', strokeDashoffset:'coordinate',
  color:'svgPaint', vectorEffect:'none|non-scaling-stroke', transform:'svgTransform', pointerEvents:'none',
  clipPath:'svgReference',clipRule:'nonzero|evenodd',mask:'svgReference'
}
export const markers={markerStart:'svgReference',markerMid:'svgReference',markerEnd:'svgReference'}
export const lettering={
  fontSize:'positive', fontWeight:'fontWeight', fontFamily:'fontFamily', fontStyle:'normal|italic|oblique',
  letterSpacing:'textOffset', textAnchor:'start|middle|end',baselineShift:'baselineShift',
  dominantBaseline:'auto|middle|central|hanging|alphabetic|text-before-edge|text-after-edge|ideographic|mathematical'
}
export const textPosition={dx:'textOffset',dy:'textOffset'}
export const svgAttributes=Object.keys({...presentation,...lettering,...textPosition,...markers}).map(
  name=>[name,name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())])
const aliases=Object.fromEntries(svgAttributes.filter(([k,s])=>k!==s).map(([k,s])=>[s,k]))
aliases['stop-color']='stopColor'
aliases['stop-opacity']='stopOpacity'
aliases['mask-type']='maskType'
aliases.xlinkHref='href'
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
    // Responsive layout owns the display size. Without a viewBox, an
    // absolute width and height define the SVG's user coordinate system.
    if ('width' in p || 'height' in p) {
      const width=length(p.width), height=length(p.height)
      if (!('box' in p)) {
        check('width' in p && 'height' in p)
        p.box=[0,0,width,height]
      } else {
        for (const key of ['width','height']) if (key in p) {
          const n=length(p[key])
          check(Number.isFinite(n) && n>0 || n==='auto' || typeof n==='string' && /^\d+(?:\.\d+)?%$/.test(n) && parseFloat(n)>0)
        }
      }
      delete p.width
      delete p.height
    }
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
  if (!Object.hasOwn(schema,'width')) rename('width','strokeWidth')
  rename('anchor','textAnchor')
  for (const k of Object.keys(p)) {
    const key=Object.hasOwn(aliases,k) ? aliases[k] : k
    if (key!==k) rename(k,key)
    if (typeof p[key]!=='string') continue
    switch (schema[key]) {
      case 'textOffset': case 'coordinate': case 'positive!': case 'positive': case 'nonnegative!': case 'nonnegative':
      case 'svgCoord': case 'svgLength': case 'svgLength!': case 'baselineShift':
        p[key]=length(p[key])
        break
      case 'alpha': case 'alpha!':
        if(tag==='Stop' && p[key].endsWith('%')){
          const n=number(p[key].slice(0,-1))
          if(typeof n==='number')p[key]=n/100
          break
        }
        p[key]=number(p[key])
        break
      case 'markerOrient': case 'fontWeight':
        p[key]=number(p[key])
        break
      case '[number,number,positive,positive]':
        p[key]=list(p[key],4)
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

// SMIL is limited to local alpha interpolation. Never let timing refer to
// events, targets or other timelines. No URL or general CSS value is valid.
export function opacitySteps(value) {
  if (typeof value!=='string' || value.length>1024) return false
  const steps=value.split(';',33)
  return steps.length>=2 && steps.length<=32 && steps.every(step=>{
    const v=number(step)
    return Number.isFinite(v) && v>=0 && v<=1
  })
}
export function svgDuration(value) {
  if (typeof value!=='string' || value.length>64) return false
  const m=/^(\d+(?:\.\d+)?|\.\d+)(ms|s)$/.exec(value)
  return !!m && Number(m[1])>0
}

// Family names are local text attributes only. Do not accept CSS functions,
// resources or declarations. Allow quoted names and ordinary fallback lists.
export function fontFamily(value) {
  if(typeof value!=='string'||value.length>256)return false
  return value.split(',').every(item=>{
    const name=item.trim()
    const quoted=name[0]==='"'||name[0]==="'"
    return (!quoted||name.at(-1)===name[0]) &&
      /^[\p{L}\p{N}_-][\p{L}\p{M}\p{N} _.-]*$/u.test(quoted?name.slice(1,-1):name)
  })
}

// A literal fragment key, never a URL resolved against the page. The
// renderer maps these local names to its own scene-specific identifiers.
export const svgId=v=>typeof v==='string' && /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(v)
export const localHref=v=>typeof v==='string' && v[0]==='#' && svgId(v.slice(1))
export function localReference(value) {
  if(typeof value!=='string' || value.length>70 || !value.startsWith('url(#') || !value.endsWith(')'))return
  const id=value.slice(5,-1)
  if(svgId(id))return id
}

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
