// A quantitative span within a categorical row. Values belong to [start, end).
import {useRef,useLayoutEffect,useState} from 'preact/hooks'

const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const formatSpan=(l,r,kind)=>kind==='day'?(r===l+1?l:l+'–'+(r-1))+' 日':clock(l)+'–'+clock(r)
export function arrange(rows,data,{row,start,end},domain){
 const [lo,hi]=domain
 if(!Number.isFinite(hi-lo)||lo>=hi)throw new Error('区间范围须递增')
 if(data.some(d=>!rows.includes(d[row])||!(Number.isFinite(d[start])&&Number.isFinite(d[end])&&d[start]<d[end]&&d[start]>=lo&&d[end]<=hi)))throw new Error('检查行名、区间起止或显示范围')
 return rows.map(key=>{
   const lasts=[]
   const bars=data.filter(d=>key===d[row]).sort((a,b)=>a[start]-b[start]||a[end]-b[end]).map(d=>{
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
 useLayoutEffect(()=>{
   const obs=new ResizeObserver(([e])=>setWidth(Math.round(e.contentRect.width)))
   obs.observe(axis.current);return()=>obs.disconnect()
 },[])
 if(!data.length)return <figure class="empty"><b>{title}</b>没有可用记录。</figure>
 const categories=rows||[...new Set(data.map(d=>d[row]))]
 let lanes
 try{lanes=arrange(categories,data,{row,start,end},domain)}
 catch(e){return <figure class="empty"><b>{title}</b>{e.message}</figure>}
 const delta=day?(hi-lo>width/32?2:1):60
 const ticks=Array.from({length:Math.ceil((hi-lo)/delta)+(day?0:1)},(_,i)=>lo+i*delta)
 const names=[...new Set(data.map(d=>d[label]??d[row]))]
 const bySlot=lanes.flatMap(r=>r.bars)
 const grid=()=>ticks.map(n=><i class="int-line" key={n} style={{left:(n-lo)*100/(hi-lo)+'%'}}/>)
 const concise=width<360
 const keys=bySlot.map(({d})=>d[a.key])
 function nav(e,k){
  if(e.key==='Escape'){a.clear();return}
  const target={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1,Home:-keys.length,End:keys.length}[e.key]
  if(target){
    e.preventDefault()
    a.clear()
    const idx=Math.max(0,Math.min(keys.length-1,keys.indexOf(k)+target))
    const buttons=e.currentTarget.closest('figure').querySelectorAll('button')
    buttons[idx].focus();a.point(keys[idx])
  }
 }
 return <figure class="interval">
  <figcaption><strong>{title}</strong><span>{a.pinned!=null?'已固定，点同一项取消':day?'连续自然日':'按实际时长排列'}</span></figcaption>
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
      return <button key={k} aria-label={d[row]+(label?' '+name:'')+' '+span} aria-pressed={k===a.pinned}
        class={'int-btn hue'+(names.indexOf(name)%4)+(focus?' chosen':'')}
        style={{left:left*100+'%',width:frac*100+'%',top:3+lane*44}}
        onPointerEnter={e=>{if(e.pointerType!=='touch')a.point(k)}} onPointerLeave={()=>a.leave(k)}
        onFocus={()=>a.point(k)} onBlur={()=>a.leave(k)} onClick={()=>a.toggle(k)} onKeyDown={e=>nav(e,k)}>
       <span class="int-fill">{label?(frac*width>=135?full:name):frac*width>=82?span:frac*width>=28?d[end]-d[start]+'天':frac*width>=14?d[end]-d[start]:''}</span>
      </button>
    })}
   </div>
  </div>)}
 </figure>
}
