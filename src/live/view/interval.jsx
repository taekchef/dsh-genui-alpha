import {useMeasure} from './measure.js'
// A quantitative span within a categorical row. Values belong to [start, end).
import {useRef,useState} from 'preact/hooks'

const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const formatSpan=(l,r,kind)=>kind==='day'?(r===l+1?l:l+'–'+(r-1))+' 日':clock(l)+'–'+clock(r)
export function arrange(rows,data,{row,start,end},domain){
 const [lo,hi]=domain
 if(!Number.isFinite(hi-lo)||lo>=hi)throw new Error('区间范围须递增')
 const groups=new Map(rows.map(key=>[key,[]]))
 for(const d of data){
   const bucket=groups.get(d[row])
   if(!bucket||!Number.isFinite(d[start])||!Number.isFinite(d[end])||d[start]>=d[end]||d[start]<lo||d[end]>hi)
     throw new Error('检查行名、区间起止或显示范围')
   bucket.push(d)
 }
 return rows.map(key=>{
   const lasts=[]
   const bars=groups.get(key).sort((a,b)=>a[start]-b[start]||a[end]-b[end]).map(d=>{
    const free=lasts.findIndex(last=>last<=d[start])
    const lane=free===-1?lasts.length:free
    lasts[lane]=d[end]
    return {d,lane,left:(d[start]-lo)/(hi-lo),width:(d[end]-d[start])/(hi-lo)}
   })
   return {key,bars,count:Math.max(1,lasts.length)}
 })
}
export function IntervalMark({plot,row,start,end,label,rows,format}){
 const {xDomain:domain,data,inspect:a,title}=plot
 const [lo,hi]=domain,day=format==='day'
 const axis=useRef()
 const [width,setWidth]=useState(480)
 useMeasure(axis,el=>setWidth(Math.round(el.clientWidth)))
 if(!data.length)return <figure class="empty"><b>{title}</b>没有可用记录。</figure>
 const categories=rows||[...new Set(data.map(d=>d[row]))]
 let lanes
 try{lanes=arrange(categories,data,{row,start,end},domain)}
 catch(e){return <figure class="empty"><b>{title}</b>{e.message}</figure>}
 const unit=day?1:60
 const slots=Math.max(1,Math.floor(width/(day?25:60)))
 const delta=Math.max(1,Math.ceil((hi-lo)/unit/slots))*unit
 const ticks=Array.from({length:Math.min(64,Math.ceil((hi-lo)/delta))},(_,i)=>lo+i*delta)
 if(!day){
   if(ticks.length>1&&(hi-ticks.at(-1))*width/(hi-lo)<60)ticks.pop()
   ticks.push(hi)
 }
 const colors=new Map()
 for(const d of data){
   const name=d[label]??d[row]
   if(!colors.has(name))colors.set(name,colors.size%4)
 }
 const bySlot=lanes.flatMap(r=>r.bars)
 const grid=()=>ticks.map(n=><i class="int-line" key={n} style={{left:(n-lo)*100/(hi-lo)+'%'}}/>)
 const concise=width<360&&ticks.every(n=>n%60===0)
 const keys=bySlot.map(({d})=>d[a.key])
 const current=bySlot[keys.indexOf(a.pinned??a.hover)]?.d
 const nameOf=d=>d[row]+(label&&d[label]!=null?' '+d[label]:'')
 const describe=d=>nameOf(d)+' '+formatSpan(d[start],d[end],format)
 function nav(e,k){
  if(e.key==='Escape'){a.clear();return}
  const target={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1,Home:-keys.length,End:keys.length}[e.key]
  if(target){
    e.preventDefault()
    const idx=Math.max(0,Math.min(keys.length-1,keys.indexOf(k)+target))
    const buttons=e.currentTarget.closest('figure').querySelectorAll('button')
    buttons[idx].focus();a.point(keys[idx])
  }
 }
 return <figure class="interval">
  <figcaption>{title&&<strong>{title}</strong>}<span class="int-info">{current?
    <><span>{nameOf(current)}</span> <b>{formatSpan(current[start],current[end],format)}</b></>:
    formatSpan(lo,hi,format)}</span></figcaption>
  <div class="int-row int-axis"><span>{day?'日期':'时刻'}</span><div ref={axis} class="int-track">{ticks.map((n,i)=>{
    const align=day?'center':i===0?'start':i===ticks.length-1?'end':'center'
    return <span key={n} class={'int-tick '+align} style={{left:(n-lo+(day ? .5 : 0))*100/(hi-lo)+'%'}}>{day?n:concise?Math.floor(n/60)+'时':clock(n)}</span>
  })}</div></div>
  {lanes.map(({key,bars,count})=><div class="int-row" key={key}><span>{key}</span>
   <div class="int-track" style={{height:count*44+6}}>
    {grid()}
    {!bars.length&&<span class="none">空闲</span>}
    {bars.map(({d,lane,left,width:frac})=>{
      const k=d[a.key],focus=k===a.current
      const name=d[label]??d[row],span=formatSpan(d[start],d[end],format)
      const full=name+' '+span
      return <button key={typeof k+k} aria-label={describe(d)} aria-pressed={k===a.pinned}
        class={'int-btn hue'+colors.get(name)+(focus?' chosen':'')}
        style={{left:left*100+'%',width:frac*100+'%',top:3+lane*44}}
        onPointerEnter={e=>{if(e.pointerType!=='touch')a.point(k)}} onPointerLeave={()=>a.leave(k)}
        onFocus={()=>a.point(k)} onBlur={()=>a.leave(k)} onClick={()=>a.toggle(k)} onKeyDown={e=>nav(e,k)}>
       <span class="int-fill">{label?(frac*width>=135?full:name):frac*width>=82?span:frac*width>=28?d[end]-d[start]+(day?'天':'分'):frac*width>=14?d[end]-d[start]:''}</span>
      </button>
    })}
   </div>
  </div>)}
 </figure>
}
