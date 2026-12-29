import {useRef,useState,useLayoutEffect} from 'preact/hooks'
const start={x:0,y:0,z:1}
const clamp=(v,limit)=>Math.max(-limit,Math.min(v,limit))
export function Viewport({pan,zoom,children}){
 const surface=useRef(),points=useRef(new Map()),movement=useRef(null),state=useRef(start)
 const [pose,setPose]=useState(start),[engaged,toggle]=useState(false)
 const {x,y,z}=pose
 const apply=(x,y,z)=>{
   const el=surface.current
   const next={x:clamp(x,(z-1)*el.clientWidth/2),y:clamp(y,(z-1)*el.clientHeight/2),z}
   state.current=next;setPose(next)
 }
 const shift=(dx,dy)=>pan&&apply(x+dx,y+dy,z)
 const change=(k,anchorX=0,anchorY=0)=>{
   if(!zoom)return
   const next=Math.max(1,Math.min(4,k))
   apply(anchorX+(x-anchorX)*next/z,anchorY+(y-anchorY)*next/z,next)
 }
 useLayoutEffect(()=>{
   const ro=new ResizeObserver(()=>{const {x,y,z}=state.current;apply(x,y,z)})
   ro.observe(surface.current);return()=>ro.disconnect()
 },[])
 const measure=()=>{
   const [first,other]=[...points.current.values()]
   if(!first)return null
   const second=other||first,r=surface.current.getBoundingClientRect()
   return {x:(first[0]+second[0]-r.left-r.right)/2,y:(first[1]+second[1]-r.top-r.bottom)/2,
    dist:other?Math.max(1,Math.hypot(first[0]-second[0],first[1]-second[1])):0}
 }
 const begin=e=>{
   if(!engaged||e.button!==0||points.current.size>=2)return
   e.currentTarget.setPointerCapture(e.pointerId)
   points.current.set(e.pointerId,[e.clientX,e.clientY])
   movement.current={pose:state.current,anchor:measure(),initial:movement.current?.initial||state.current}
 }
 const move=e=>{
   if(!points.current.has(e.pointerId))return
   points.current.set(e.pointerId,[e.clientX,e.clientY])
   const pos=measure(),{pose:old,anchor:a}=movement.current
   const scale=zoom&&a.dist?Math.max(1,Math.min(4,old.z*pos.dist/a.dist)):old.z
   apply((pan?pos.x:a.x)+(old.x-a.x)*scale/old.z,(pan?pos.y:a.y)+(old.y-a.y)*scale/old.z,scale)
 }
 const finish=e=>{
   if(!points.current.delete(e.pointerId))return
   movement.current=points.current.size?{initial:movement.current.initial,pose:state.current,anchor:measure()}:null
 }
 const cancel=e=>{
   if(e?.pointerId!==undefined&&!points.current.has(e.pointerId))return
   const initial=movement.current?.initial
   if(initial)apply(initial.x,initial.y,initial.z)
   points.current.clear();movement.current=null
 }
 const reset=()=>{cancel();apply(0,0,1);toggle(false)}
 const keyboard=e=>{
   const cmds={ArrowLeft:()=>shift(45,0),ArrowRight:()=>shift(-45,0),ArrowUp:()=>shift(0,35),ArrowDown:()=>shift(0,-35),'+':()=>change(z+.5),'=':()=>change(z+.5),'-':()=>change(z-.5),Home:reset,Escape:()=>{cancel();toggle(false)}}
   if(Object.hasOwn(cmds,e.key)){e.preventDefault();cmds[e.key]()}
 }
 return <section class="viewport">
   <div class={'vpWindow'+(engaged?' enabled':'')} ref={surface} tabIndex={0} role="group" aria-label="局部视野，方向键平移，加减键缩放，Home 复位" onKeyDown={keyboard}
    onPointerDown={begin} onPointerMove={move} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}>
    <div style={{transform:'translate('+x+'px,'+y+'px) scale('+z+')'}}>{children}</div>
   </div>
   <div class="vpTools">
     <button aria-pressed={engaged} onClick={()=>{cancel();toggle(!engaged)}}>{engaged?'退出手势':'开启手势'}</button>
     <div><button aria-label="缩小" disabled={!zoom||z<=1} onClick={()=>change(z-.5)}>−</button>
     <span aria-live="polite">{Math.round(z*100)}%</span>
     <button aria-label="放大" disabled={!zoom||z>=4} onClick={()=>change(z+.5)}>＋</button></div>
     <button onClick={reset}>复位</button>
   </div>
   {pan&&z>1&&<div class="vpMoves">{[['左',45,0,'←'],['上',0,35,'↑'],['下',0,-35,'↓'],['右',-45,0,'→']].map(([t,dx,dy,s])=><button key={t} aria-label={'向'+t+'查看'} onClick={()=>shift(dx,dy)}>{s}</button>)}</div>}
   {engaged&&<div class="vpText">双指缩放，放大后单指拖动。退出手势即可滚动页面。</div>}
 </section>
}
