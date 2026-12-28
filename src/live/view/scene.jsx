import {h} from 'preact'
import {useContext,useId,useLayoutEffect,useRef,useState} from 'preact/hooks'
import {svgAttributes,svgPaint} from '../svg.js'
import {themeStyle} from './layout.jsx'
import {ViewportMode} from './viewport.jsx'
import {useMeasure} from './measure.js'
import {useDrawingLabels} from './drawing-labels.js'
import {activateSvg,inspectItem} from './inspect.js'

export const paint=v=>['body','muted','accent','danger','surface','rule','soft'].includes(v)?'var(--'+v+')':
  svgPaint(v)?v:'currentColor'

// The catalog decides which presentation attributes can reach SVG. Keep
// geometry and gesture bindings separate from this list of browser names.
function attributes(fields){
  const out={}
  for(const [key,name] of svgAttributes){
    const v=fields[key]
    if(v===undefined)continue
    if(key==='stroke'||key==='fill'||key==='color')out[name]=paint(v)
    else if(Array.isArray(v))out[name]=key==='transform'?'matrix('+v.join(' ')+')':v.join(' ')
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

// The inverse CTM accounts for CSS scaling and a zoomed Viewport. Direct
// links follow the pointer even while a formula preview is in flight.
export function Scene({box,alt,children,through,animate,adaptive=true,project,invalidated,previewing}){
  const svg=useRef(),gesture=useRef(null),hint=useId()
  const {locked:viewMode,zoom}=useContext(ViewportMode)
  const [selected,select]=useState(null),[preview,show]=useState(null),[width,resize]=useState(0)
  const pending=useRef(new Map()),handles=new Map()
  let hasRegions=false, adjustLabels=adaptive
  function collect(nodes){
    for(const n of nodes){
      if(n.fields?.adaptive===true)adjustLabels=true
      if(n.fields?.inspect || n.tag==='Group' && n.fields.label)hasRegions=true
      if(n.drag&&n.fields.onCommit)handles.set(n.drag.id,n)
      if(n.tag==='Group'||n.tag==='Theme')collect(n.children)
    }
  }
  collect(children)
  const interactive=handles.size>0
  useMeasure(svg,interactive?el=>resize(el.clientWidth):null,[interactive])
  useDrawingLabels(svg,adjustLabels,interactive,previewing||!!preview)
  const [left,top,w,hgt]=box
  const limit=([x,y])=>[bound(x,left,w),bound(y,top,hgt)]
  const valid=g=>g&&handles.get(g.id)?.id===g.target&&g.box===box.join(' ')
  function current(id){
    const saved=pending.current.get(id)
    if(valid(preview)&&preview.id===id)return preview.point
    if(saved?.seq>through&&valid(saved))return saved.point
    return handles.get(id)?.fields.at
  }
  function draw(n,ink={adaptive}){
    if(typeof n!=='object')return n
    if(n.tag==='Theme')return <g key={n.id} style={{...themeStyle(n.fields),colorScheme:n.fields.scheme}}>{n.children.map(c=>draw(c,ink))}</g>
    const fields={...n.fields}
    for(const name of ['a','b','at']){
      const id=n.links?.[name]
      if(id&&handles.has(id))fields[name]=current(id)
    }
    const attr=attributes(fields)
    if(n.links)attr['data-direct']=''
    const {tag,id}=n
    const link=fields.inspect
    if(link && !viewMode && !selected)Object.assign(attr,inspectItem(link,true),{
      class:'inspect-item',role:'button',tabindex:0,
      'aria-label':fields.label??link.key+' '+link.item,
      'aria-pressed':link.pin?link.pinned===link.item:undefined
    })
    if(tag==='Group'){
      if(fields.at)attr.transform='translate('+fields.at.join(' ')+')'+(attr.transform?' '+attr.transform:'')
      if(n.drag && n.fields.onCommit && !viewMode)Object.assign(attr,grip(n))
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
      const childInk={fill:attr.fill??ink.fill,stroke:attr.stroke??ink.stroke,adaptive:fields.adaptive??ink.adaptive}
      return <g key={id} {...attr}>{n.children.map(c=>draw(c,childInk))}</g>
    }
    const {a,b,at,r,rx,ry,size,points,d}=fields
    const solid=tag==='Dot'||tag==='Label'||tag==='Polygon'
    attr.fill??=ink.fill??(solid?'currentColor':'none')
    attr.stroke??=ink.stroke??(solid||tag==='Rect'||tag!=='Line'&&attr.fill!=='none'?'none':'currentColor')
    switch(tag){
      case 'Line':return <line key={id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} {...attr}/>
      case 'Polyline':case 'Polygon': {
        const Shape=tag==='Polygon'?'polygon':'polyline'
        return <Shape key={id} points={points.map(p=>p.join(',')).join(' ')} {...attr}/>
      }
      case 'Path':return <path key={id} d={d} {...attr}/>
      case 'Rect':return <rect key={id} x={at[0]} y={at[1]} width={size[0]} height={size[1]} rx={rx} ry={ry} {...attr}/>
      case 'Circle':case 'Dot':return <circle key={id} cx={at[0]} cy={at[1]} r={r} {...attr}/>
      case 'Label':return <text key={id} x={at[0]} y={at[1]} data-fixed={(fields.adaptive??ink.adaptive)?undefined:''} {...attr}>{n.children}</text>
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
  function commit(id,point){
    const n=handles.get(id)
    if(!n||viewMode)return cancel()
    const seq=n.fields.onCommit(point)
    if(Number.isSafeInteger(seq))pending.current.set(id,{id,target:n.id,point,box:box.join(' '),seq})
    show(null)
    select(null)
  }
  function start(e){
    if(gesture.current?.pointer===e.pointerId)cancel()
    if(viewMode||e.button!==0||gesture.current||!e.isPrimary)return
    const hit=e.target.closest('[data-drag]')
    const id=hit?.dataset.drag??selected
    const ptr=local(e)
    if(!ptr||!handles.has(id))return
    e.stopPropagation()
    e.preventDefault()
    const base=current(id)
    gesture.current={id,target:handles.get(id).id,box:box.join(' '),pointer:e.pointerId,
      x:e.clientX,y:e.clientY,place:!hit,dx:base[0]-ptr[0],dy:base[1]-ptr[1]}
    svg.current.setPointerCapture(e.pointerId)
    hit?.focus({preventScroll:true})
  }
  function drag(e,final=false){
    const g=gesture.current
    if(!g||g.pointer!==e.pointerId)return
    e.stopPropagation()
    if(viewMode||!valid(g)||!final && e.buttons===0)return cancel()
    const p=local(e)
    if(!p)return cancel()
    g.moved||=Math.hypot(e.clientX-g.x,e.clientY-g.y)>3
    const point=limit(g.place?p:[p[0]+g.dx,p[1]+g.dy])
    if(!final){
      if(g.moved&&!g.place){
        show({...g,point})
        project(g.target,point)
      }
      return
    }
    gesture.current=null
    if(!g.place&&!g.moved)select(g.id===selected?null:g.id)
    else if(g.place&&g.moved)cancel()
    else commit(g.id,point)
  }
  function keyboard(e,id){
    if(viewMode)return
    if(e.key==='Escape'){
      e.stopPropagation()
      cancel()
      return
    }
    if(gesture.current)return
    const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    const toggle=e.key==='Enter'||e.key===' '
    if(!Array.isArray(delta)&&!toggle)return
    e.stopPropagation()
    e.preventDefault()
    if(toggle)select(selected===id?null:id)
    else commit(id,limit(current(id).map((v,i)=>v+delta[i]*(e.shiftKey?10:1))))
  }
  function pointerCancel(e){
    if(e.pointerId===gesture.current?.pointer)cancel()
  }
  function grip({drag:{id,label}}){
    return {
      'data-drag':id,role:'button',tabindex:0,
      'aria-pressed':selected===id,'aria-label':label+'　'+position(current(id)),'aria-describedby':hint,
      onKeyDown:e=>keyboard(e,id),onBlur:()=>{if(!gesture.current)cancel()}
    }
  }
  // A handle may arrive after the drawing is already in use. Keep the
  // same plane and SVG so earlier groups keep focus and pointer capture.
  const chosen=handles.get(selected)
  return <div class={'scene'+(chosen?' placing':'')} data-animate={animate||undefined}>
    <div class="scene-plane">
    <svg ref={svg} viewBox={box.join(' ')} role={interactive||hasRegions?'group':'img'} aria-label={alt}
      {...interactive && {onPointerDown:start,onPointerMove:e=>drag(e),onPointerUp:e=>drag(e,true),
        onPointerCancel:pointerCancel,onLostPointerCapture:pointerCancel}}>
      {children.map(n=>draw(n))}
      {!viewMode&&[...handles.values()].map(n=>{
        if(n.tag==='Group')return null
        const {drag:{id},fields:{r}}=n
        // Enlarge the visible handle, not its invisible touch padding.
        const point=current(id),hitRadius=Math.max(r,22*w/Math.max(1,width*zoom))
        return <circle key={id} class="grip" data-moving={preview?.id===id||undefined} {...grip(n)} cx={point[0]} cy={point[1]} r={hitRadius}/>
      })}
    </svg>
    </div>
    {interactive&&<div class="gesture-hint" id={hint}>
      {viewMode?'缩放中，松手后可继续编辑。':chosen?
       '已选中'+chosen.drag.label+'，点新位置或按 Esc 取消。':'拖动或点选放置，方向键可微调。'}
    </div>}
  </div>
}
