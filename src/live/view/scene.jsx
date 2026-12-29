import {h} from 'preact'
import {useContext,useId,useLayoutEffect,useRef,useState} from 'preact/hooks'
import {svgAttributes,svgPaint,localReference} from '../svg.js'
import {trackPoint,trackValue,trackStep} from '../track.js'
import {Position} from './precision.jsx'
import {themeStyle} from './layout.jsx'
import {Viewport,ViewportMode} from './viewport.jsx'
import {useMeasure} from './measure.js'
import {useDrawingLabels} from './drawing-labels.js'
import {activateSvg,inspectItem} from './inspect.js'

export const paint=v=>['body','muted','accent','danger','surface','rule','soft'].includes(v)?'var(--'+v+')':
  svgPaint(v)?v:'currentColor'
const transform=v=>Array.isArray(v)?'matrix('+v.join(' ')+')':v

// The catalog decides which presentation attributes can reach SVG. Keep
// geometry and gesture bindings separate from this list of browser names.
function attributes(fields,scope){
  const out={}
  for(const [key,name] of svgAttributes){
    const v=fields[key]
    if(v===undefined)continue
    const ref=localReference(v)
    if(ref)out[name]='url(#'+scope+'-'+ref+')'
    else if(key==='stroke'||key==='fill'||key==='color')out[name]=paint(v)
    else if(Array.isArray(v))out[name]=key==='transform'?transform(v):v.join(' ')
    else out[name]=v
  }
  return out
}

export function Image({asset,alt}) {
  if(typeof asset!=='string'||asset.length>349560||
     !/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(asset))return <span>{alt}</span>
  return <img class="raster" src={asset} alt={alt}/>
}
const bound=(v,start,size)=>Math.max(-1e6,Math.min(1e6,Math.max(start,Math.min(start+size,v))))
const position=([x,y])=>Math.round(x*100)/100+'，'+Math.round(y*100)/100

// A standalone SVG without intrinsic dimensions starts at 300 x 150.
// Measure in that same space on every content change, so percentages never
// feed a previous fitted size back into the next measurement.
const intrinsic=[0,0,300,150]
function fitArtwork(el){
  el.setAttribute('viewBox',intrinsic.join(' '))
  const {x,y,width,height}=el.getBBox({stroke:true,markers:true})
  if(![x,y,width,height].every(Number.isFinite)||!(width||height))return
  const pad=Math.max(4,Math.max(width,height)*.025)
  // Leave room for line caps, including horizontal and vertical lines.
  const w=Math.max(width+2*pad,height/3),h=height+2*pad
  el.setAttribute('viewBox',[x-(w-width)/2,y-pad,w,h].join(' '))
}

// The inverse CTM accounts for CSS scaling and a zoomed Viewport. Direct
// links follow the pointer even while a formula preview is in flight.
export function Scene({box,alt,children,through,animate,adaptive=true,project,invalidated,previewing}){
  const svg=useRef(),gesture=useRef(null),hint=useId()
  const [reduce,setReduce]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  useLayoutEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)')
    const update=()=>setReduce(media.matches)
    media.addEventListener('change',update)
    return ()=>media.removeEventListener('change',update)
  },[])
  const {locked:viewMode,zoom,inside}=useContext(ViewportMode)
  const [selected,select]=useState(null),[preview,show]=useState(null),[width,resize]=useState(0)
  const pending=useRef(new Map()),handles=new Map()
  let hasRegions=false, adjustLabels=adaptive
  function collect(nodes){
    for(const n of nodes){
      if((n.tag==='Label'||n.tag==='Group')&&n.fields?.adaptive===true)adjustLabels=true
      if(n.fields?.inspect || n.tag==='Group' && n.fields.label)hasRegions=true
      if(n.drag&&n.fields.onCommit)handles.set(n.drag.id,n)
      if(n.tag==='Group'||n.tag==='Theme')collect(n.children)
    }
  }
  collect(children)
  const interactive=handles.size>0
  useMeasure(svg,interactive?el=>resize(el.clientWidth):null,[interactive])
  useLayoutEffect(()=>{
    if(!box)fitArtwork(svg.current)
  })
  // A small, passive diagram can reuse the existing camera without
  // taking over an authored viewport, drag, press or inspection gesture.
  const magnify=useDrawingLabels(svg,adjustLabels,interactive,previewing||!!preview,
    adaptive&&!inside&&!interactive&&!hasRegions)
  const [left,top,w,hgt]=box??intrinsic
  const padding=width?22*w/(width*zoom):0
  // The default control has a screen size. Authored art keeps its own units.
  const radius=n=>n.drag?.marker && padding ? padding*n.fields.r/22 : n.fields.r
  const limit=([x,y])=>[bound(x,left,w),bound(y,top,hgt)]
  const valid=g=>g&&handles.get(g.id)?.id===g.target&&g.box===box.join(' ')
  function edit(id){
    if(preview?.id===id&&valid(preview))return preview
    const saved=pending.current.get(id)
    if(saved?.seq>through&&valid(saved))return saved
  }
  function current(id){
    const n=handles.get(id), change=edit(id)
    if(!change)return n?.fields.at
    // Read the pointer on the press-time track, draw the latest input on
    // the track computed by the preview. Moving the track cannot feed back
    // into the gesture's input coordinates.
    return previewing && n.drag.track ? trackPoint(n.drag.track,change.value) : change.point
  }
  const reading=id=>edit(id)?.value??handles.get(id)?.drag.track?.value
  function draw(n,ink={adaptive}){
    if(typeof n!=='object')return n
    if(n.tag==='Theme')return <g key={n.id} style={{...themeStyle(n.fields),colorScheme:n.fields.scheme}}>{n.children.map(c=>draw(c,ink))}</g>
    const fields={...n.fields}
    for(const name of ['a','b','at']){
      const id=n.links?.[name]
      if(id&&handles.has(id))fields[name]=current(id)
    }
    const {tag,id}=n
    if(tag==='SvgTitle')return <title key={id}>{n.children.join('')}</title>
    if(tag==='SvgAnimate')return reduce?null:<animate key={id} attributeName={fields.attributeName}
      values={fields.values} dur={fields.dur} repeatCount={fields.repeatCount}/>
    // References never leave this drawing, even when adjacent SVGs use
    // the same author-supplied ids. Keep all element/attribute names fixed.
    if(tag==='Defs')return <defs key={id}>{n.children.map(c=>draw(c,{definition:true}))}</defs>
    const local=fields.id===undefined?undefined:hint+'-'+fields.id
    const {x,y,width:elementWidth,height}=fields
    if(tag==='Pattern'||tag==='Mask'||tag==='SvgSymbol'){
      const children=n.children.map(c=>draw(c,ink))
      const {patternUnits,patternContentUnits,patternTransform,maskUnits,maskContentUnits,maskType}=fields
      const viewBox=fields.viewBox?.join(' ')
      if(tag==='SvgSymbol')return <symbol key={id} id={local} viewBox={viewBox}>{children}</symbol>
      if(tag==='Mask')return <mask key={id} id={local} width={elementWidth} mask-type={maskType}
        {...{x,y,height,maskUnits,maskContentUnits}}>{children}</mask>
      return <pattern key={id} id={local} width={elementWidth} patternTransform={transform(patternTransform)}
        {...{x,y,height,viewBox,patternUnits,patternContentUnits}}>{children}</pattern>
    }
    if(tag==='ClipPath')return <clipPath key={id} id={hint+'-'+fields.id}
      clipPathUnits={fields.clipPathUnits} {...attributes(fields,hint)}>
      {n.children.map(c=>draw(c,ink))}
    </clipPath>
    if(tag==='Stop')return <stop key={id} offset={fields.offset} stop-opacity={fields.stopOpacity}
      stop-color={fields.stopColor===undefined?undefined:paint(fields.stopColor)}/>
    if(tag==='Marker'||tag==='LinearGradient'||tag==='RadialGradient'){
      const children=n.children.map(c=>draw(c,tag==='Marker'?{}:ink))
      const {gradientUnits,x1,x2,y1,y2,cx,cy,r,fx,fy,markerWidth,markerHeight,markerUnits,refX,refY,orient,viewBox}=fields
      if(tag==='Marker')return <marker key={id} id={local} viewBox={viewBox?.join(' ')}
        {...{markerWidth,markerHeight,markerUnits,refX,refY,orient}}>{children}</marker>
      const gradient={gradientUnits,gradientTransform:transform(fields.gradientTransform),spreadMethod:fields.spreadMethod}
      if(tag==='LinearGradient')return <linearGradient key={id} id={local} {...gradient} {...{x1,x2,y1,y2}}>{children}</linearGradient>
      return <radialGradient key={id} id={local} {...gradient} {...{cx,cy,r,fx,fy}}>{children}</radialGradient>
    }
    const attr=attributes(fields,hint)
    if(local)attr.id=local
    if(tag==='TextPath'||tag==='SvgUse')attr.href='#'+hint+'-'+fields.href.slice(1)
    if(tag==='TextPath')return <textPath key={id} startOffset={fields.startOffset} {...attr}>
      {n.children.map(c=>draw(c,ink))}
    </textPath>
    if(tag==='TSpan')return <tspan key={id} x={x} y={y} {...attr}>{n.children.map(c=>draw(c,ink))}</tspan>
    if(n.links)attr['data-direct']=''
    if(n.drag?.marker)attr.class='handle-mark'
    const link=fields.inspect
    // SVG inherits pointer-events. A decorative layer can pass hits through,
    // but a nested control and its painted children must keep their hit area.
    const control=!!(ink.control||n.drag||link||fields.transfer||fields.label)
    if(control)attr['pointer-events']='auto'
    if(link && !viewMode && !selected)Object.assign(attr,inspectItem(link,true),{
      class:'inspect-item',role:'button',tabindex:0,
      'aria-label':fields.label??link.key+' '+link.item,
      'aria-pressed':link.pin?link.pinned===link.item:undefined
    })
    if(tag==='Group'){
      // Place the authored origin at the current grip position. While a
      // computed preview catches up only the remaining delta moves locally.
      const [ox,oy]=n.drag?.origin??[0,0]
      if(fields.at)attr.transform='translate('+(fields.at[0]-ox)+' '+(fields.at[1]-oy)+')'+(attr.transform?' '+attr.transform:'')
      if(fields.style?.cursor==='pointer')attr.cursor='pointer'
      const movable=n.drag && n.fields.onCommit && !viewMode
      if(movable)Object.assign(attr,grip(n))
      else if(fields.transfer && !viewMode && !selected)Object.assign(attr,fields.transfer)
      else if(fields.label && (!link || fields.onPress) && !viewMode && !selected){
        Object.assign(attr,{role:'button','aria-label':fields.label,'aria-pressed':fields.selected})
        if(!fields.onPress)attr['aria-disabled']=true
        else {
          const press=()=>{if(!gesture.current)fields.onPress()}
          Object.assign(attr,{
            class:'scene-press',tabindex:0,
            onClick:e=>{e.stopPropagation();press()},
            onKeyDown:e=>{
              if(link && e.key==='Escape'){e.stopPropagation();link.clear()}
              else activateSvg(e,press)
            }
          })
        }
      }
      const childInk={fill:attr.fill??ink.fill,stroke:attr.stroke??ink.stroke,adaptive:fields.adaptive??ink.adaptive,control,definition:ink.definition}
      return <g key={id} {...attr}>
        {movable&&<circle class="grip-pad" aria-hidden="true" cx={ox} cy={oy} r={padding}/>}
        {n.children.map(c=>draw(c,childInk))}
      </g>
    }
    const {a,b,at,rx,ry,size,points,d}=fields
    if(n.children.length && tag!=='Label')attr.children=n.children.map(c=>draw(c,ink))
    if(tag==='SvgUse')return <use key={id} x={x} y={y} width={elementWidth} height={height} fill={ink.fill??'currentColor'} {...attr}/>
    const solid=tag==='Dot'||tag==='Label'||tag==='Polygon'
    // Reusable artwork inherits paint from its native <use> instance.
    if(!ink.definition){
      attr.fill??=ink.fill??(solid?'currentColor':'none')
      attr.stroke??=ink.stroke??(solid||tag==='Rect'||tag!=='Line'&&attr.fill!=='none'?'none':'currentColor')
    }
    // A border on the host spans a CSS pixel. On a narrow figure an
    // authored rule can be a fraction of one. Give guide strokes enough
    // contrast without touching fill, width, dashes or literal colours.
    if(tag!=='Label'&&(fields.adaptive??ink.adaptive)){
      if(attr.stroke==='var(--rule)')attr.stroke='color-mix(in srgb,var(--rule),var(--body) 17%)'
      if(attr.stroke==='var(--soft)')attr.stroke='color-mix(in srgb,var(--soft),var(--body) 10%)'
    }
    switch(tag){
      case 'Line':return <line key={id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} {...attr}/>
      case 'Polyline':case 'Polygon': {
        const Shape=tag==='Polygon'?'polygon':'polyline'
        return <Shape key={id} points={points.map(p=>p.join(',')).join(' ')} {...attr}/>
      }
      case 'Path':return <path key={id} d={d} {...attr}/>
      case 'Rect':return <rect key={id} x={at[0]} y={at[1]} width={size[0]} height={size[1]} rx={rx} ry={ry} {...attr}/>
      case 'Ellipse':return <ellipse key={id} cx={at[0]} cy={at[1]} rx={rx} ry={ry} {...attr}/>
      case 'Circle':case 'Dot':return <circle key={id} cx={at[0]} cy={at[1]} r={radius(n)} {...attr}/>
      case 'Label':return <text key={id} x={at[0]} y={at[1]}
        data-fixed={(fields.adaptive??ink.adaptive)&&!n.children.some(c=>typeof c==='object')?undefined:''} {...attr}>
        {n.children.map(c=>draw(c,ink))}
      </text>
    }
  }
  function cancel(){
    const g=gesture.current
    gesture.current=null
    if(g)project(g.target,null)
    if(g&&svg.current?.hasPointerCapture(g.pointer))svg.current.releasePointerCapture(g.pointer)
    show(null)
    select(null)
  }
  useLayoutEffect(()=>{
    if(!interactive)return
    window.addEventListener('blur',cancel)
    document.addEventListener('visibilitychange',cancel)
    return ()=>{
      window.removeEventListener('blur',cancel)
      document.removeEventListener('visibilitychange',cancel)
      if(gesture.current)project(gesture.current.target,null)
    }
  },[interactive])
  // Collapsing the editor between pointerdown and pointerup moves the
  // next button out from under the pointer. Keep keyboard dismissal immediate.
  useLayoutEffect(()=>{
    if(!selected)return
    const outside=e=>{if(!svg.current.closest('.scene').contains(e.target))select(null)}
    document.addEventListener('pointerup',outside,true)
    return ()=>document.removeEventListener('pointerup',outside,true)
  },[selected])
  useLayoutEffect(()=>{
    for(const [id,edit] of pending.current){
      if(through>=edit.seq||!valid(edit))pending.current.delete(id)
    }
    if(gesture.current && (viewMode||!valid(gesture.current)))cancel()
    if(selected&&(viewMode||!handles.has(selected)))select(null)
  })
  useLayoutEffect(()=>{
    if(gesture.current && invalidated?.includes(gesture.current.target))cancel()
    if(selected && invalidated?.includes(handles.get(selected)?.id))select(null)
  },[invalidated])
  function local(e){
    const matrix=svg.current.getScreenCTM()
    if(!matrix)return null
    const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
    return Number.isFinite(x)&&Number.isFinite(y)?[x,y]:null
  }
  function commit(id,value){
    const n=handles.get(id)
    if(!n||viewMode)return cancel()
    const point=n.drag.track?trackPoint(n.drag.track,value):value
    const seq=n.fields.onCommit(value)
    if(Number.isSafeInteger(seq))pending.current.set(id,{id,target:n.id,point,value,box:box.join(' '),seq})
    show(null)
    select(null)
  }
  // The transparent padding of a later mark must not steal its neighbour's
  // centre. Only arbitrate within actual hit areas, never over the background.
  function target(e,[x,y]){
    let hit=e.target.closest('[data-drag]')
    if(!hit||!e.target.matches('.grip,.grip-pad'))return hit
    let best=Infinity
    for(const el of document.elementsFromPoint(e.clientX,e.clientY)){
      const item=el.closest('[data-drag]')
      if(!item||!svg.current.contains(item))continue
      const [a,b]=current(item.dataset.drag)
      const distance=Math.hypot(x-a,y-b)
      if(distance<best){best=distance;hit=item}
    }
    return hit
  }
  function start(e){
    if(gesture.current?.pointer===e.pointerId)cancel()
    if(viewMode||e.button!==0||gesture.current||!e.isPrimary)return
    const ptr=local(e)
    if(!ptr)return
    const hit=target(e,ptr),id=hit?.dataset.drag??selected,n=handles.get(id)
    if(!n)return
    e.stopPropagation()
    e.preventDefault()
    const base=current(id)
    // Once selected, the extra touch padding should not swallow a nearby
    // destination. A second tap on the visible handle still deselects it.
    const padTap=selected===id&&e.target.matches('.grip,.grip-pad')&&
      Math.hypot(base[0]-ptr[0],base[1]-ptr[1])>Math.max(radius(n)??0,3*padding/22)
    gesture.current={id,target:n.id,track:n.drag.track,value:reading(id),box:box.join(' '),pointer:e.pointerId,
      x:e.clientX,y:e.clientY,place:!hit,padTap,dx:base[0]-ptr[0],dy:base[1]-ptr[1],
      screenX:e.screenX,screenY:e.screenY,point:ptr}
    svg.current.setPointerCapture(e.pointerId)
    if(hit){
      // Programmatic focus can inherit the previous keyboard ring. Keep
      // focus for Escape and arrows without framing the art after a drag.
      hit.dataset.pointer=''
      hit.focus({preventScroll:true})
    }
  }
  function drag(e,final=false){
    const g=gesture.current
    if(!g||g.pointer!==e.pointerId)return
    e.stopPropagation()
    if(viewMode||!valid(g)||!final && e.buttons===0)return cancel()
    // A reply can reflow between a drag preview and release. Client
    // coordinates then change under a stationary pointer. Keep the last
    // actual sample, never use screen pixels to calculate SVG distances.
    const still=final && e.screenX===g.screenX && e.screenY===g.screenY
    const p=still?g.point:local(e)
    if(!p)return cancel()
    if(!still){
      g.moved||=Math.hypot(e.clientX-g.x,e.clientY-g.y)>3
      g.screenX=e.screenX
      g.screenY=e.screenY
      g.point=p
    }
    const place=g.place||g.padTap&&!g.moved
    const raw=place?p:[p[0]+g.dx,p[1]+g.dy]
    // Keep the press-time track and the last projected value. In particular
    // a delayed preview must not change the side of a circular seam.
    const value=g.track?trackValue(g.track,raw,g.value,g):limit(raw)
    if(!final){
      if(g.moved&&!g.place){
        g.value=value
        show({...g,point:g.track?trackPoint(g.track,value):value})
        project(g.target,value)
      }
      return
    }
    gesture.current=null
    if(!place&&!g.moved)select(g.id===selected?null:g.id)
    else if(g.place&&g.moved)cancel()
    else commit(g.id,value)
  }
  function keyboard(e,id){
    if(viewMode)return
    if(e.key==='Tab'&&!e.shiftKey&&id===selected){
      const editor=svg.current.closest('.scene').querySelector('.position input')
      if(editor){e.preventDefault();editor.focus()}
      return
    }
    if(e.key==='Escape'){
      e.stopPropagation()
      cancel()
      return
    }
    if(gesture.current||e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
    const {track}=handles.get(id).drag
    const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    const toggle=e.key==='Enter'||e.key===' '
    const plane=Array.isArray(track?.value)
    const end=track&&!plane&&(e.key==='Home'||e.key==='End')
    if(!Array.isArray(delta)&&!toggle&&!end)return
    e.stopPropagation()
    e.preventDefault()
    const step=e.shiftKey?10:1
    if(toggle){if(!e.repeat)select(selected===id?null:id)}
    else if(end)commit(id,e.key==='Home'?track.min:trackStep(track,track.max,0))
    else if(plane)commit(id,trackStep(track,reading(id),delta.map(v=>v*step)))
    else if(track)commit(id,trackStep(track,reading(id),(delta[0]-delta[1])*step))
    else commit(id,limit(current(id).map((v,i)=>v+delta[i]*step)))
  }
  function pointerCancel(e){
    if(e.pointerId===gesture.current?.pointer)cancel()
  }
  function grip({drag:{id,label,track,marker}}){
    return {
      'data-drag':id,tabindex:0,'aria-describedby':hint,'data-selected':selected===id||undefined,
      'data-marker':marker||undefined,
      ...(track&&!Array.isArray(track.value)?{role:'slider','aria-label':label,'aria-valuenow':reading(id),
        'aria-valuemin':track.min,'aria-valuemax':track.max}:
        {role:'button','aria-pressed':selected===id,'aria-label':label+'　'+position(track?reading(id):current(id))}),
      // Chromium can still start a scroll from an unpainted SVG hit area.
      // Leave the rest of the figure and all multi-touch to the viewport.
      ontouchstart:e=>{if(e.cancelable&&e.touches.length===1)e.preventDefault()},
      onBlur:e=>{delete e.currentTarget.dataset.pointer},
      onKeyDown:e=>{delete e.currentTarget.dataset.pointer;keyboard(e,id)}
    }
  }
  // A handle may arrive after the drawing is already in use. Keep the
  // same plane and SVG so earlier groups keep focus and pointer capture.
  const chosen=handles.get(selected)
  const focusHandle=()=>svg.current.querySelector('[data-selected]')?.focus({preventScroll:true})
  const picture=<div class={'scene'+(chosen?' placing':'')} data-animate={animate||undefined}
    onFocusOut={e=>{
      if(document.documentElement.matches(':active'))return
      const other=e.relatedTarget?.closest('[data-drag]')?.dataset.drag
      if(!gesture.current&&(!e.currentTarget.contains(e.relatedTarget)||other&&other!==selected))cancel()
    }}>
    {/* Leave large or deliberately zoomable drawings alone. In a wide
        column a small square diagram needn't occupy the whole screen.
        Size the plane, not just the SVG, so its hit coordinates agree. */}
    <div class="scene-plane" style={box&&adaptive&&!inside?{
      maxWidth:'max('+w+'px,'+26*Math.max(1,w/hgt)+'em)',marginInline:'auto'
    }:undefined}>
    <svg ref={svg} viewBox={box?.join(' ')} role={interactive||hasRegions?'group':'img'} aria-label={alt}
      {...interactive && {onPointerDown:start,onPointerMove:e=>drag(e),onPointerUp:e=>drag(e,true),
        onPointerCancel:pointerCancel,onLostPointerCapture:pointerCancel}}>
      {children.map(n=>draw(n))}
      {!viewMode&&[...handles.values()].map(n=>{
        if(n.tag==='Group')return null
        const {drag:{id}}=n
        // Enlarge the visible handle, not its invisible touch padding.
        const point=current(id)
        if(n.tag==='Ellipse')return <ellipse key={id} class="grip" data-moving={preview?.id===id||undefined}
          {...grip(n)} cx={point[0]} cy={point[1]} rx={Math.max(n.fields.rx,padding)} ry={Math.max(n.fields.ry,padding)}/>
        const hitRadius=Math.max(radius(n),padding)
        return <circle key={id} class="grip" data-moving={preview?.id===id||undefined} {...grip(n)} cx={point[0]} cy={point[1]} r={hitRadius}/>
      })}
    </svg>
    </div>
    {interactive&&<div class="gesture-hint" hidden={!chosen||viewMode}>
      <span id={hint}>
        {chosen?'已选中'+chosen.drag.label+'，点新位置或按 Esc 取消。':'可拖动或点选放置。'}
        <span class="gesture-keys">方向键微调，按住 Shift 加速。</span>
      </span>
      {chosen?.drag.track&&<Position key={chosen.id+':'+reading(selected)} track={chosen.drag.track}
        label={chosen.drag.label} value={reading(selected)}
        save={n=>{focusHandle();commit(selected,n)}} cancel={()=>{focusHandle();cancel()}}/>}
    </div>}
  </div>
  return magnify?<Viewport focusZoom={magnify}>{picture}</Viewport>:picture
}
