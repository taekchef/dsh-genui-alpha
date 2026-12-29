import {h, Fragment, toChildArray} from 'preact'
import {useState, useRef, useLayoutEffect} from 'preact/hooks'
import {IntervalMark} from './interval.jsx'
import {ExtraPlot,AreaMark} from './layers.jsx'
export function useInspect(data,key,{fallback}={}){
 const [hover,point]=useState(null), [pinned,pin]=useState(null)
 const valid=k=>data.some(r=>r[key]===k)
 useLayoutEffect(()=>{if(pinned!=null&&!valid(pinned))pin(null);if(hover!=null&&!valid(hover))point(null)})
 const display=data.find(o=>o[key]===(pinned??hover??fallback))??data[0]
 return {key,pinned,display,current:display?.[key],hover,
   point:v=>point(v),leave:v=>point(last=>last===v?null:last),
   toggle:v=>{point(null);pin(a=>a===v?null:v)},clear:()=>{point(null);pin(null)}}
}
const nfmt=n=>n==null?'—':String(n).replace(/^-/,'−')
const cycle=(values,here,delta)=>values[Math.max(0,Math.min(values.length-1,here+delta))]
function Glyph({index,x,y,r,fill,stroke,width}){
 const props={fill,stroke,'stroke-width':width}
 return index%2?<path d={`M${x} ${y-r*1.16} l${r*1.16} ${r*1.16} l${-r*1.16} ${r*1.16} l${-r*1.16} ${-r*1.16} Z`} {...props}/>:<circle cx={x} cy={y} r={r} {...props}/>
}
function useWidth(r){
 const [w,set]=useState(570)
 useLayoutEffect(()=>{
  const read=()=>set(Math.max(210, Math.round(r.current?.clientWidth||570)))
  read()
  const obs=new ResizeObserver(read);obs.observe(r.current);return ()=>obs.disconnect()
 },[])
 return w
}
export function Table({data,columns,inspect:a,sortable,unit}){
 const [sort,order]=useState(null), props=columns.map((c,i)=>{
  const key=typeof c==='string'?c:c.name
  const get=typeof c==='string'?r=>r[key]:c.value
  const numeric=data.some(r=>Number.isFinite(get(r)))
  return {key,get,numeric,i}
 })
 const rows=data.map((r,i)=>({r,i}))
 if(sortable&&sort){
  const get=props[sort.i].get
  rows.sort((a,b)=>{
   const x=get(a.r),y=get(b.r)
   if(x==null||y==null)return x==null&&y==null?a.i-b.i:x==null?1:-1
   return ((typeof x==='number'?x-y:x===y?0:x>y?1:-1)*sort.dir)||a.i-b.i
  })
 }
 const header=p=>{
   const dir=sortable&&sort?.i===p.i?sort.dir:0
   const label=<>{p.key}{p.numeric&&unit&&<span class="table-unit"> ({unit})</span>}</>
   return <th key={p.key} class={p.numeric?'num':''} scope="col" aria-sort={dir?(dir===1?'ascending':'descending'):undefined}>{sortable?
     <button type="button" aria-label={p.key+(p.numeric&&unit?' ('+unit+')':'')} onClick={()=>order({i:p.i,dir:dir===1?-1:1})}>{label}
       <svg viewBox="0 0 12 16" width="12" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path opacity={dir===-1?0:1} d="m3 6 3-3 3 3"/><path opacity={dir===1?0:1} d="m3 10 3 3 3-3"/></svg>
     </button>:label}</th>
 }
 return data.length===0?null:<div class="table-scroll" tabIndex={0} role="region" aria-label="数据表"><table>
   <thead><tr>{props.map(header)}</tr></thead>
   <tbody>{rows.map(({r,i})=>{
     const key=a?r[a.key]:i
     const events=a?{
       onPointerEnter:e=>{if(e.pointerType!=='touch')a.point(key)},onPointerLeave:()=>a.leave(key),
       onClick:()=>a.toggle(key),onFocus:()=>a.point(key),onBlur:()=>a.leave(key),
       onKeyDown:e=>{if(e.key==='Escape')a.clear()}
     }:{}
     return <tr key={key} {...events} class={a?'inspect'+(a.current===key?' current':'')+(a.pinned===key?' pin':''):''}>
      {props.map(p=><td key={p.key} class={p.numeric?'num':''}>
       {!p.i&&a?<button aria-pressed={a.pinned===key} aria-label={key+' 查值'}>{key}</button>:p.get(r)==null?<span aria-label="缺测">—</span>:nfmt(p.get(r))}
      </td>)}
     </tr>
   })}</tbody>
 </table></div>
}

// Each layer borrows Plot's coordinate system, record identity and input handling.
export function LineMark({frame:f}){
 return f.y.map((k,j)=><g key={k} class={'s'+j}>
  <path class="series-line" d={f.data.map((r,i)=>r[k]==null?'':(i&&f.data[i-1][k]!=null?'L':'M')+f.X(i)+' '+f.Y(r[k])).join(' ')}/>
  {f.data.map((r,i)=>r[k]!=null&&<Glyph key={i} index={j} x={f.X(i)} y={f.Y(r[k])} r={f.idx===i?5:3.2} fill={f.idx===i?'var(--series)':'var(--paper)'} stroke="var(--series)" width={1.7}/>)}
 </g>)
}
export function DotMark({frame:f,where}){
 return f.data.map((d,i)=>{const v=d[f.y[0]];if(v==null||!where(v))return null
 return <g key={i}><circle cx={f.X(i)} cy={f.Y(v)} r={6.8} fill="var(--danger)" stroke="var(--paper)" stroke-width="2"/>
 <circle cx={f.X(i)} cy={f.Y(v)} r={2} fill="var(--paper)"/></g>})
}
export function RuleY({frame:f,value,label}){
 return <g class="rule"><line x1={f.left} x2={f.right} y1={f.Y(value)} y2={f.Y(value)} stroke="var(--danger)" stroke-dasharray="5 4"/><text x={f.right} y={f.Y(value)-6} text-anchor="end">{label}</text></g>
}
export function BarMark({frame:f}){
 const w=Math.min(50,f.unit*.57)
 return f.data.map((d,i)=>{
  const v=d[f.y[0]],x=f.X(i),baseline=f.Y(0)
  if(v==null)return <text key={i} x={x} y={baseline-10} class="tick" text-anchor="middle">缺</text>
  return <g key={i}>
   <rect x={x-w/2} y={Math.min(f.Y(v),baseline)} rx={v===0?0:4} width={w} height={Math.max(2,Math.abs(f.Y(v)-baseline))} opacity={1} fill="var(--s0)"/>
   <text x={x} y={f.Y(v)+(v<0?15:-7)} text-anchor="middle" class="barValue">{nfmt(v)}</text>
  </g>
 })
}
export const LineChart=props=><Plot {...props}><LineMark/></Plot>
export function Plot(props){
 const marks=toChildArray(props.children),args=t=>marks.find(m=>m.type===t)?.props
 const interval=args(IntervalMark),area=args(AreaMark),bar=args(BarMark),dot=args(DotMark)
 if(interval)return <IntervalMark plot={props} {...interval}/>
 if(area||bar?.stack||(dot&&props.xType==='number'))return <ExtraPlot {...props} area={area} dot={dot} bar={bar} line={!!args(LineMark)}/>
 const {data,y,title}=props
 if(!data.some(d=>y.some(k=>Number.isFinite(d[k]))))return <figure class="empty"><b>{title}</b><span>{data.length?'所有记录均缺测，保留原始记录。':'没有符合条件的记录。'}</span></figure>
 return <Draw {...props}/>
}
function Draw({x,y,title,data,unit,inspect:a,children}){
 const ref=useRef(),width=useWidth(ref),height=width<410?202:228,[kbd,keyMode]=useState(false)
 const layers=toChildArray(children),bar=layers.some(l=>l.type===BarMark)
 const vals=data.flatMap(d=>y.map(k=>d[k])).filter(Number.isFinite)
 layers.filter(l=>l.type===RuleY).forEach(l=>vals.push(l.props.value))
 if(bar)vals.push(0)
 let lo=Math.min(...vals),hi=Math.max(...vals)
 if(lo===hi){lo-=2;hi+=2}
 const step=[1,2,4,5,10,20,25,50,100,200].find(s=>s>=(hi-lo)/5)||500
 const bottom=Math.floor(lo/step)*step,top=Math.ceil(hi/step)*step
 const ticks=Array.from({length:1+Math.round((top-bottom)/step)},(_,i)=>top-i*step)
 const left=36,right=width-(bar?5:22),low=height-(bar?42:32),high=24
 const span=(right-left)/Math.max(1,data.length-(bar?0:1)),origin=left+(bar?span/2:0)
 const X=i=>origin+i*span,Y=v=>low-(v-bottom)/(top-bottom)*(low-high)
 const idx=data.findIndex(d=>d[a.key]===a.current),row=data[idx]
 const frame={data,y,idx,unit:span,X,Y,left,right}
 const active=a.pinned!=null||a.hover!=null||kbd
 const keys=data.map(d=>d[a.key])
 const at=e=>cycle(keys,Math.round((e.clientX-ref.current.getBoundingClientRect().left-origin)/span),0)
 function nav(e){
   const delta=({ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,Home:-data.length,End:data.length})[e.key]
   if(delta){e.preventDefault();a.clear();a.point(cycle(keys,idx,delta));keyMode(true)}
   if(e.key==='Enter'||e.key===' '){e.preventDefault();a.toggle(a.current)}
   if(e.key==='Escape'){a.clear();keyMode(false)}
 }
 return <figure class="plot">
  <figcaption><strong>{title}</strong>
   <div class="legend">{y.map((k,j)=><span class={'s'+j} key={k}><i/>{k} <b>{row[k]==null?'缺测':nfmt(row[k])+' '+unit}</b></span>)}</div>
  </figcaption>
  <div ref={ref} class="chart" tabIndex={0} role="slider" aria-valuemin={1} aria-valuemax={data.length} aria-valuenow={idx+1}
   aria-valuetext={[row[x], ...y.map(k=>k+(row[k]==null?'缺测':row[k]+unit))].join('，')}
   aria-label={title+'，方向键查值，回车固定，Esc 取消'}
   onPointerMove={e=>{if(e.pointerType!=='touch'&&a.pinned==null)a.point(at(e))}}
   onPointerLeave={()=>{if(!kbd)a.point(null)}}
   onClick={e=>{keyMode(false);a.toggle(at(e))}} onKeyDown={nav} onBlur={()=>{keyMode(false);a.point(null)}}>
   <svg width="100%" height={height} aria-hidden="true">
    {ticks.map(t=><g key={t}><line class={'axis'+(t===0?' zero':'')} x1={left} x2={right} y1={Y(t)} y2={Y(t)}/><text x={left-8} y={Y(t)+4} text-anchor="end" class="tick">{nfmt(t)}</text></g>)}
    {bar?<rect stroke={a.pinned!=null?"var(--accent)":"none"} x={X(idx)-span*.44} y={high-19} width={span*.88} height={low-high+38} fill="var(--selected)" rx={6}/>:<line class={'guide'+(a.pinned?' pinned':'')} x1={X(idx)} x2={X(idx)} y1={high} y2={low}/>}
    {layers.map(({type,props},i)=>h(type,{...props,frame,key:i}))}
    {data.map((d,i)=><text key={i} x={X(i)} y={height-6} text-anchor="middle" class={'tick'+(i===idx?' current':'')}>{d[x]}</text>)}
   </svg>
   {active&&<div aria-hidden="true" class="chart-tip" style={{left:Math.min(width-137,Math.max(0,X(idx)+(X(idx)>width/2?-145:12))),top:4}}>
    <strong>{row[x]}{a.pinned!=null?' · 已固定':''}</strong>
    {y.map((k,j)=><div key={k} class={'s'+j}><i/>{k}<b>{row[k]==null?'缺测':nfmt(row[k])+' '+unit}</b></div>)}
   </div>}
  </div>
 </figure>
}
