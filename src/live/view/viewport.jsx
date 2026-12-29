import {createContext} from 'preact'
import {Icon} from './icons.jsx'
import {useMeasure} from './measure.js'
import {useLayoutEffect,useMemo,useRef,useState} from 'preact/hooks'

export const ViewportMode=createContext({locked:false,zoom:1})
const start={x:0,y:0,z:1}
const clamp=(v,limit)=>Math.max(-limit,Math.min(v,limit))
const scale=z=>Math.max(1,Math.min(4,z))
const local=(x,y,box)=>({x:x-(box.left+box.right)/2,y:y-(box.top+box.bottom)/2})

// At fit, a single finger scrolls the chat. After a deliberate zoom, the
// background pans directly. The drawing's own actions still take priority.
export function Viewport({pan=true,zoom=true,children,focusZoom=2}){
  const surface=useRef(),points=useRef(new Map()),movement=useRef(null),state=useRef(start)
  const lastTap=useRef(null)
  const [pose,setPose]=useState(start),[active,toggle]=useState(false)
  const [pinching,pinch]=useState(false)
  const {x,y,z}=pose,engaged=zoom&&pan&&active&&z>1
  // Translation changes the SVG transform, not the nodes in the drawing.
  const locked=engaged||pinching
  const mode=useMemo(()=>({locked,zoom:z,inside:true}),[locked,z])
  const bounds=()=>(surface.current.querySelector('.scene-plane')||surface.current).getBoundingClientRect()
  function apply(x,y,z,box=bounds(),smooth=false){
    const next={x:pan?clamp(x,(z-1)*box.width/2):0,y:pan?clamp(y,(z-1)*box.height/2):0,z,smooth}
    if(z===1)toggle(false)
    state.current=next
    setPose(next)
  }
  function cancel(e){
    if(e&&!points.current.has(e.pointerId))return
    lastTap.current=null
    const initial=movement.current?.initial
    movement.current=null
    for(const id of points.current.keys()){
      if(surface.current?.hasPointerCapture(id))surface.current.releasePointerCapture(id)
    }
    points.current.clear()
    pinch(false)
    if(initial)apply(initial.x,initial.y,initial.z)
  }
  // Keep the drawing coordinate under the fingers, pointer or double tap
  // in the same place, up to the limits of the artwork.
  function transform(old,a,pos,z,box,smooth){
    apply(pos.x+(old.x-a.x)*z/old.z,pos.y+(old.y-a.y)*z/old.z,z,box,smooth)
  }
  function zoomAt(z,event,smooth=true){
    const box=bounds()
    const at=event?local(event.clientX,event.clientY,box):start
    transform(state.current,at,at,scale(z),box,smooth)
  }
  useMeasure(surface,()=>{
    // Toggling the hint changes the surrounding height, not the drawing.
    // Do not interrupt a pinch that already began on the same plane.
    const box=bounds(),old=movement.current?.box
    if(zoom&&old&&old.width===box.width&&old.height===box.height)return
    cancel()
    const {x,y,z}=state.current
    if(!zoom||!pan)toggle(false)
    apply(x,y,zoom?z:1,box)
  },[zoom,pan])
  useLayoutEffect(()=>{
    if(!zoom)return
    const leave=()=>cancel()
    const el=surface.current
    // Trackpad pinches arrive as Ctrl+wheel in Chromium. Leave ordinary
    // wheel and two-finger scrolling alone, including over an enlarged SVG.
    const wheel=e=>{
      if(!e.ctrlKey||!e.deltaY||!e.cancelable||points.current.size||!e.target.closest('svg'))return
      e.preventDefault()
      lastTap.current=null
      const factor=e.deltaMode===0 ? .01 : .12
      zoomAt(state.current.z*Math.exp(-e.deltaY*factor),e,false)
    }
    el.addEventListener('wheel',wheel,{passive:false})
    window.addEventListener('blur',leave)
    document.addEventListener('visibilitychange',leave)
    return ()=>{
      el.removeEventListener('wheel',wheel)
      window.removeEventListener('blur',leave)
      document.removeEventListener('visibilitychange',leave)
    }
  },[zoom,pan])

  // Start a fresh baseline when a finger joins or leaves. Keep the first
  // pose until the whole gesture finishes, so cancellation is atomic.
  function measure(box){
    const [first,other]=points.current.values(),second=other||first
    return {...local((first.x+second.x)/2,(first.y+second.y)/2,box),
      dist:other?Math.max(1,Math.hypot(first.x-second.x,first.y-second.y)):0}
  }
  function baseline(){
    const box=bounds()
    movement.current={box,pose:state.current,anchor:measure(box),initial:movement.current?.initial||state.current}
  }
  function begin(e){
    if(!zoom||e.button!==0||!e.target.closest('svg'))return
    const background=engaged||!e.target.closest('[role=button],[data-drag],.placing')
    if(!background)lastTap.current=null
    if(!background&&e.pointerType!=='touch')return
    // The first target can disappear before pointerup during streaming.
    // Never combine a fresh contact with a stale pointer ID.
    if(e.isPrimary&&points.current.size)cancel()
    if(points.current.size>=2||!points.current.size&&!e.isPrimary)return
    const point={x:e.clientX,y:e.clientY}
    if(background&&!points.current.size)point.tap={...point,t:e.timeStamp}
    points.current.set(e.pointerId,point)
    if(points.current.size===1){
      if(!background)return
      if(!pan||state.current.z<=1){
        // A mouse has no implicit capture. Release outside the graphic
        // must still end this tap and leave the next pinch available.
        if(e.pointerType==='mouse')e.currentTarget.setPointerCapture(e.pointerId)
        return
      }
    }else{
      lastTap.current=null
      for(const p of points.current.values())p.tap=null
      pinch(true)
    }
    // Capture changes owner here. The child's lostpointercapture must not
    // cancel this pinch. ViewportMode rolls back any in-progress Scene edit.
    for(const id of points.current.keys())e.currentTarget.setPointerCapture(id)
    baseline()
  }
  function move(e){
    const p=points.current.get(e.pointerId)
    if(!p)return
    p.x=e.clientX;p.y=e.clientY
    if(p.tap&&Math.hypot(p.x-p.tap.x,p.y-p.tap.y)>6)p.tap=null
    if(!movement.current)return
    const {box,pose:old,anchor:a}=movement.current,pos=measure(box)
    const next=a.dist?scale(old.z*pos.dist/a.dist):old.z
    transform(old,a,pos,next,box)
  }
  function finish(e){
    if(!points.current.has(e.pointerId))return
    move(e)
    const {tap}=points.current.get(e.pointerId)
    points.current.delete(e.pointerId)
    if(points.current.size)baseline()
    else{
      movement.current=null
      pinch(false)
      const last=lastTap.current
      lastTap.current=null
      if(!tap||e.timeStamp-tap.t>350)return
      if(last&&last.type===e.pointerType&&tap.t-last.t<350&&Math.hypot(tap.x-last.x,tap.y-last.y)<22)
        zoomAt(state.current.z>1?1:focusZoom,e)
      else lastTap.current={...tap,type:e.pointerType}
    }
  }

  function shift(dx,dy){
    cancel()
    const {x,y,z}=state.current
    apply(x+dx,y+dy,z)
  }
  function change(step){
    cancel()
    zoomAt(state.current.z+step)
  }
  function reset(){cancel();zoomAt(1)}
  function keyboard(e){
    if(e.ctrlKey||e.metaKey||e.altKey||!zoom)return
    if(e.key==='Escape'&&(engaged||pinching||movement.current)){
      e.preventDefault()
      cancel()
      toggle(false)
      return
    }
    if(e.target!==surface.current&&!e.target.closest('.vpTools'))return
    const cmds={'+':()=>change(.5),'=':()=>change(.5),'-':()=>change(-.5),Home:reset,Escape:reset}
    if(pan&&z>1)Object.assign(cmds,{ArrowLeft:()=>shift(45,0),ArrowRight:()=>shift(-45,0),ArrowUp:()=>shift(0,35),ArrowDown:()=>shift(0,-35)})
    if(Object.hasOwn(cmds,e.key)){e.preventDefault();cmds[e.key]()}
  }
  return <section class="viewport" onKeyDown={keyboard}>
    <div class={'vpWindow'+(engaged?' enabled':zoom?' zoomable':'')+(pan&&z>1?' zoomed':'')+(pose.smooth?' ease':'')} ref={surface} tabIndex={zoom?0:undefined} role="group"
      aria-label={zoom?'双击图面放大或还原，双指缩放，'+(pan?'方向键平移，':'')+'加减键缩放，Home 复位':'图形'}
      style={{'--vp-transform':'translate('+x+'px,'+y+'px) scale('+z+')'}}
      onPointerDownCapture={begin} onPointerMoveCapture={move} onPointerUpCapture={finish}
      onPointerCancelCapture={cancel} onLostPointerCapture={e=>{if(e.target===surface.current)cancel(e)}}>
      <ViewportMode.Provider value={mode}>{children}</ViewportMode.Provider>
    </div>
    {zoom&&<div class="vpTools" role="group" aria-label="调整视野">
      <span class="ed-vh" aria-live="polite">{Math.round(z*100)}%</span>
      {engaged&&<div class="vpMoves">
        <button aria-label="缩小" onClick={()=>change(-.5)}><Icon name="minus" size={18}/></button>
        <button aria-label="继续放大" disabled={z>=4} onClick={()=>change(.5)}><Icon name="plus" size={18}/></button>
        {[['左',45,0,'←'],['上',0,35,'↑'],['下',0,-35,'↓'],['右',-45,0,'→']].map(([t,dx,dy,s])=>
          <button key={t} aria-label={'向'+t+'查看'} onClick={()=>shift(dx,dy)}>{s}</button>)}
      </div>}
      {pan&&z>1&&<button class="vpAdjust" aria-expanded={engaged} aria-pressed={engaged}
        aria-label={engaged?'退出平移':'平移模式'} title={engaged?'退出平移':'手动调整视野'} onClick={e=>{
          cancel()
          if(!engaged&&e.detail===0)surface.current.focus({preventScroll:true})
          toggle(!engaged)
        }}>
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">
          <path d="M12 2v20M2 12h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3"/>
        </svg>
      </button>}
      <button class="vpFit" aria-label={z>1?'复位':'放大'} title={z>1?'查看全图':'放大，或双击想看的位置'}
        onClick={z>1?reset:()=>change(focusZoom-1)}>
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">
          {z>1?<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>:
            <><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5M7.5 10.5h6M10.5 7.5v6"/></>}
        </svg>
      </button>
    </div>}
  </section>
}
