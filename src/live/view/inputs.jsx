import {useId,useRef} from 'preact/hooks'

// An ordered pair is one controlled value. Neither endpoint swaps identity.
export function RangeSlider({label,value,min=0,max=100,step=1,unit='',onChange,disabled=false}){
 const id=useId(),rail=useRef(null),gesture=useRef(null)
 const [lower,upper]=value
 const scale=max-min
 const pct=n=>100*(n-min)/scale+'%'
 const bounds=(i,pair)=>i===0?[min,pair[1]]:[pair[0],max]
 const quantize=x=>+(min+Math.round((x-min)/step)*step).toPrecision(14)
 function change(pair,i,n){
   const [lo,hi]=bounds(i,pair)
   const aligned=quantize(hi)>hi+1e-9?quantize(hi-step):quantize(hi)
   const next=Math.max(lo,Math.min(aligned,quantize(n)))
   if(next===pair[i])return pair
   const updated=i===0?[next,pair[1]]:[pair[0],next]
   onChange(updated)
   return updated
 }
 function down(e){
   if(disabled||e.button!==0||!e.isPrimary||gesture.current)return
   const box=rail.current.getBoundingClientRect()
   if(!box.width)return
   const ratio=scale/box.width
   const at=min+(e.clientX-box.left)*ratio
   const hit=e.target.classList.contains('duo-thumb')
   const i=hit?Number(e.target===rail.current.lastElementChild):Math.abs(at-lower)<Math.abs(at-upper)?0:1
   const same=lower===upper
   const hold=hit||Math.abs(at-value[i])/ratio<=12
   const g={id:e.pointerId,start:value,last:value,i,ratio,x:e.clientX,at,hold,same}
   gesture.current=g
   e.currentTarget.setPointerCapture(g.id)
   // A click on the empty rail would otherwise blur the chosen thumb
   // after this handler, so the keyboard could no longer cancel the edit.
   if(e.pointerType==='mouse')e.preventDefault()
   rail.current.children[i].focus({preventScroll:true})
   if(!hold&&e.pointerType==='mouse')move(e)
 }
 function move(e,final=false){
   const g=gesture.current
   if(!g||e.pointerId!==g.id||disabled)return
   const dx=e.clientX-g.x
   if(!g.moved&&Math.abs(dx)<3&&g.hold&&!final)return
   const next=(g.hold?g.start[g.i]:g.at)+dx*g.ratio
   if(!g.moved&&g.same&&next!==g.start[0]){
     g.i=next<g.start[0]?0:1
     rail.current.children[g.i].focus({preventScroll:true})
   }
   g.moved=true
   g.last=change(g.last,g.i,next)
   if(final) gesture.current=null
 }
 function cancel(e){
   const g=gesture.current
   if(!g||e.pointerId!==undefined&&e.pointerId!==g.id)return
   gesture.current=null
   if(!disabled&&g.last!==g.start)onChange(g.start)
 }
 function keyboard(e,i){
   if(disabled)return
   if(e.key==='Escape'){cancel(e);return}
   const [lo,hi]=bounds(i,value)
   const n=value[i]
   const next={ArrowLeft:n-step,ArrowDown:n-step,ArrowRight:n+step,ArrowUp:n+step,
     PageDown:n-10*step,PageUp:n+10*step,Home:lo,End:hi}[e.key]
   if(next==null||gesture.current)return
   e.preventDefault()
   change(value,i,next)
 }
 const format=n=>n+(unit?' '+unit:'')
 return <section class="duo" aria-labelledby={id} role="group" aria-disabled={disabled}>
  <div class="duo-heading"><span id={id}>{label}</span><b>{lower} – {format(upper)}</b></div>
  <div class="duo-hit" onPointerDown={down} onPointerMove={e=>move(e)}
    onPointerUp={e=>move(e,true)} onPointerCancel={cancel} onLostPointerCapture={cancel}>
   <div class="duo-track" ref={rail} style={{'--lo':pct(lower),'--hi':pct(upper),'--span':(upper-lower)/scale}}>
    {value.map((n,i)=>{
     const [lo,hi]=bounds(i,value)
     return <span class="duo-thumb" key={i} tabIndex={disabled?-1:0} role="slider"
       aria-label={label+(i===0?'下限':'上限')} aria-disabled={disabled}
       aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={n} aria-valuetext={format(n)}
       style={{left:pct(n)}} onKeyDown={e=>keyboard(e,i)}/>
    })}
   </div>
  </div>
  <div class="duo-extent" aria-hidden="true"><span>{format(min)}</span><span>{format(max)}</span></div>
 </section>
}
