import {useMeasure} from './measure.js'
import {axis as numericAxis,short} from './plot.jsx'
import {paint} from './scene.jsx'
// A quantitative span within a categorical row. Values belong to [start, end).
import {useRef,useState} from 'preact/hooks'

const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
// One accessible target per record. Several spans (e.g. planned/actual)
// occupy parallel bands, and their milestones stay with the same record.
function arrange(rows,data,spans,points,domain){
 const [lo,hi]=domain
 const groups=new Map(rows.map(key=>[key,[]]))
 for(const d of data){
   const dots=points.filter(({x,where})=>Number.isFinite(d[x])&&(!where||where.has(d[x])))
   const positions=dots.map(({x})=>d[x])
   const start=Math.min(...spans.map(s=>d[s.start]),...positions)
   const end=Math.max(...spans.map(s=>d[s.end]),...positions)
   if(start<lo||end>hi)return null
   groups.get(d[spans[0].row]).push({d,dots,start,end})
 }
 return rows.map(key=>{
   const lasts=[]
   // When a lane forks, keep the longer span on the original line.
   const bars=groups.get(key).sort((a,b)=>a.start-b.start||b.end-a.end).map(item=>{
    const free=lasts.findIndex(last=>last<=item.start)
    const lane=free===-1?lasts.length:free
    lasts[lane]=item.end
    return {...item,lane,left:(item.start-lo)/(hi-lo),width:(item.end-item.start)/(hi-lo)}
   })
   return {key,bars,count:Math.max(1,lasts.length)}
 })
}
export function IntervalMark({plot,marks}){
 const {xDomain:domain,data,inspect:a,title,unit=''}=plot
 const layers=tag=>marks.filter(m=>m.tag===tag).map(m=>m.fields)
 const spans=layers('IntervalMark'),rules=layers('RuleX')
 const {row}=spans[0],multi=spans.length>1
 const points=layers('DotMark').map(({x,where,tone},i)=>({
   x:x??plot.x??spans[0].end,where:where&&new Set(where),color:tone?paint(tone):i?'var(--s'+(i%6)+')':'var(--body)'
 }))
 const rows=spans.find(s=>s.rows)?.rows,format=spans.find(s=>s.format)?.format
 const [lo,hi]=domain,day=format==='day',numeric=format==='number'
 const instant=n=>numeric?n+(unit?' '+unit:''):day?n+' 日':clock(n)
 const formatSpan=(l,r)=>numeric?l+'–'+r+(unit?' '+unit:''):
   day?(r===l+1?l:l+'–'+(r-1))+' 日':clock(l)+'–'+clock(r)
 const categories=rows||[...new Set(data.map(d=>d[row]))]
 const lanes=arrange(categories,data,spans,points,domain)
 const outside=!lanes||rules.some(r=>r.value<lo||r.value>hi)
 const axis=useRef()
 const [width,setWidth]=useState(480)
 useMeasure(axis,el=>setWidth(Math.round(el.clientWidth)),[outside])
 if(outside)return <figure class="empty"><b>{title}</b>区间或标记超出横轴范围。</figure>
 const stride=day?1:60
 const slots=Math.max(1,Math.floor(width/(day?25:60)))
 const delta=Math.max(1,Math.ceil((hi-lo)/stride/slots))*stride
 let ticks
 if(numeric){
   const gap=(hi-lo)/slots
   const inner=numericAxis(domain,domain,Math.min(64,slots)).ticks.filter(n=>n-lo>=gap && hi-n>=gap)
   ticks=[lo,...inner,hi]
 }else ticks=Array.from({length:Math.min(64,Math.ceil((hi-lo)/delta))},(_,i)=>lo+i*delta)
 if(!day&&!numeric){
   if(ticks.length>1&&(hi-ticks.at(-1))*width/(hi-lo)<60)ticks.pop()
   ticks.push(hi)
 }
 const colors=new Map()
 for(const d of data){
   const name=d[spans[0].label]??d[row]
   if(!colors.has(name))colors.set(name,colors.size%4)
 }
 const bySlot=lanes.flatMap(r=>r.bars)
 const grid=()=>ticks.map(n=><i class="int-line" key={n} style={{left:(n-lo)*100/(hi-lo)+'%'}}/>)
 const concise=width<360&&ticks.every(n=>n%60===0)
 const keys=bySlot.map(({d})=>d[a.key])
 const current=bySlot[keys.indexOf(a.pinned??a.hover)]
 const nameOf=d=>[...new Set([d[row],...spans.map(s=>s.label?d[s.label]:null).filter(v=>v!=null)])].join(' ')
 const details=({d,dots},brief=false)=>[
   ...spans.map(s=>multi&&brief&&numeric?d[s.start]+'–'+d[s.end]:
     (multi&&!brief?s.start+'–'+s.end+' ':'')+formatSpan(d[s.start],d[s.end])),
   ...dots.map(({x})=>x+' '+instant(d[x]))
 ].join(' · ')
 const readout=<span class="int-info">{current?
   <><span>{nameOf(current.d)}</span> <b title={details(current)}>{details(current,true)}</b></>:
   formatSpan(lo,hi)}</span>
 const compact=numeric&&!title
 const laneHeight=44+(spans.length-1)*34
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
  {!compact&&<figcaption>{title&&<strong>{title}</strong>}{readout}</figcaption>}
  {(multi||points.length>0||rules.length>0)&&<div class="int-keys">
    {multi&&spans.map(({start,end},i)=><span key={i}><i class={'hue'+i%4}/>{start}–{end}</span>)}
    {points.map(({x,color},i)=><span key={'point'+i}><i class="dot-key" style={{background:color}}/>{x}</span>)}
    {rules.map(({value,label},i)=><span key={'rule'+i}><i class="int-rule"/>{label||'参考线'} {instant(value)}</span>)}
  </div>}
  <div class="int-row int-axis"><span>{numeric?unit:day?'日期':'时刻'}</span><div ref={axis} class="int-track">{compact&&current?readout:ticks.map((n,i)=>{
    const align=day?'center':i===0?'start':i===ticks.length-1?'end':'center'
    return <span key={n} class={'int-tick '+align} style={{left:((n-lo+(day ? .5 : 0))/(hi-lo))*100+'%'}}>{numeric?short(n):day?n:concise?Math.floor(n/60)+'时':clock(n)}</span>
  })}</div></div>
  {lanes.map(({key,bars,count})=><div class="int-row" key={key}><span>{key}</span>
   <div class="int-track" style={{height:count*laneHeight+6}}>
    {grid()}
    {!bars.length&&<span class="none">空闲</span>}
    {rules.map(({value},i)=><i key={'rule'+i} class="int-rule" style={{left:(value-lo)/(hi-lo)*100+'%'}}/>)}
    {bars.map(item=>{
      const {d,dots,lane,left,width:frac}=item
      const k=d[a.key],focus=k===a.current
      const portion=(v,from=item.start)=>(v-from)/(item.end-item.start)*100+'%'
      return <button key={typeof k+k} aria-label={nameOf(d)+' '+details(item)} aria-pressed={k===a.pinned}
        class={'int-btn'+(focus?' chosen':'')}
        style={{left:left*100+'%',width:frac*100+'%',top:3+lane*laneHeight,height:laneHeight}}
        onPointerEnter={e=>{if(e.pointerType!=='touch')a.point(k)}} onPointerLeave={()=>a.leave(k)}
        onFocus={()=>a.point(k)} onBlur={()=>a.leave(k)} onClick={()=>a.toggle(k)} onKeyDown={e=>nav(e,k)}>
       {spans.map(({label,start,end},i)=>{
         const name=d[label]??d[row],span=formatSpan(d[start],d[end])
         const px=width*((d[end]-d[start])/(hi-lo))
         const caption=label?(numeric?name:px>=135?name+' '+span:name):px>=82?span:numeric?'':
           px>=28?d[end]-d[start]+(day?'天':'分'):px>=14?d[end]-d[start]:''
         return <span key={i} class={'int-fill hue'+(multi?i%4:colors.get(name))}
           style={{top:6+34*i,left:portion(d[start]),right:portion(item.end,d[end])}}>
           {numeric&&label?<span class="int-name">{caption}</span>:caption}
         </span>
       })}
       {dots.map(({x,color},i)=><i key={'dot'+i} class="int-dot" style={{left:portion(d[x]),background:color}}/>)}
      </button>
    })}
   </div>
  </div>)}
 </figure>
}
