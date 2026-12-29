import {h} from 'preact'
import {useId,useRef} from 'preact/hooks'

// Keep calendar days and wall-clock times separate. Never create instants inside the editor.
export function TemporalField({label,type,value,onChange,error,readOnly,disabled,onCommit}){
 const id=useId()
 return <div class="field temporal">
  <label htmlFor={id}>{label}</label>
  <input type={type} id={id} value={value} readOnly={readOnly} disabled={disabled}
    aria-invalid={!!error} aria-describedby={error?id+'err':undefined}
    onInput={e=>onChange(e.currentTarget.value)}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.isComposing&&!readOnly&&e.currentTarget.validity.valid)onCommit?.(e.currentTarget.value)}}/>
  {error&&<span class="error" role="alert" id={id+'err'}>{error}</span>}
 </div>
}

// An ordered pair is one controlled value. Neither endpoint swaps identity.
export function RangeSlider({label,value,min,max,step=1,unit='',onChange,disabled=false}){
 const id=useId(),rail=useRef(null),gesture=useRef(null)
 const [lower,upper]=value
 const scale=max-min
 const pct=n=>100*(n-min)/scale+'%'
 const bounds=(i,pair)=>i===0?[min,pair[1]]:[pair[0],max]
 const quantize=x=>+(min+Math.round((x-min)/step)*step).toPrecision(14)
 function change(pair,i,n){
   const [lo,hi]=bounds(i,pair)
   const next=Math.max(lo,Math.min(hi,quantize(n)))
   if(next===pair[i])return pair
   const updated=i===0?[next,pair[1]]:[pair[0],next]
   onChange(updated)
   return updated
 }
 function down(e){
   if(disabled||e.button!==0||!e.isPrimary||gesture.current)return
   const box=rail.current.getBoundingClientRect()
   const ratio=scale/box.width
   const at=min+(e.clientX-box.left)*ratio
   const i=Math.abs(at-lower)<Math.abs(at-upper)?0:1
   const same=lower===upper
   const hold=Math.abs(at-value[i])/ratio<=12
   const g={id:e.pointerId,start:value,last:value,i,ratio,x:e.clientX,at,hold,same}
   gesture.current=g
   e.currentTarget.setPointerCapture(g.id)
   if(!same)rail.current.children[i].focus({preventScroll:true})
 }
 function move(e,final=false){
   const g=gesture.current
   if(!g||e.pointerId!==g.id||disabled)return
   const dx=e.clientX-g.x
   if(!g.moved&&Math.abs(dx)<3&&!final)return
   const next=(g.hold?g.start[g.i]:g.at)+dx*g.ratio
   if(!g.moved&&g.same){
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
   <div class={'duo-track'+((upper-lower)/scale<.07?' close':'')} ref={rail} style={{'--lo':pct(lower),'--hi':pct(upper)}}>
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
