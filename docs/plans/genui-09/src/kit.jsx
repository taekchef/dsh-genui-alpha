import {h,Fragment,createContext} from 'preact'
import {useContext,useLayoutEffect,useRef,useState} from 'preact/hooks'

export const System=createContext({})
export const Paragraph=({children})=><p>{children}</p>
export const Bold=({children})=><strong>{children}</strong>
export const Heading=({level=2,children})=>h('h'+level,null,children)
export const Live=({children})=><div class="live">{children}</div>
export const Text=({size='body',tone='body',weight='regular',children})=><span class={'txt t-'+size+' ink-'+tone+' wt-'+weight}>{children}</span>
export const Value=({size='body',unit='',digits,children})=><span class={'val t-'+size}><b>{children==null?'—':digits==null?children:Number(children).toFixed(digits)}</b>{children!=null&&unit&&<small>{unit}</small>}</span>
export const Stack=({gap='md',children})=><div class={'stack gap-'+gap}>{children}</div>
export const Row=({gap='md',align='center',justify='start',children})=><div class={'row gap-'+gap} style={{alignItems:align,justifyContent:justify==='between'?'space-between':'flex-'+justify}}>{children}</div>
export const Grid=({min=192,gap='md',children})=><div class={'grid gap-'+gap} style={{'--min':min+'px'}}>{children}</div>
export const Surface=({tone='surface',children})=><section class={'surface base-'+tone}>{children}</section>
export const Press=({onPress,variant='default',selected,children})=><button class={'press v-'+variant} type="button" aria-pressed={selected} onClick={onPress}>{children}</button>
export const Slider=({label,min,max,value,unit='',onChange,step=1})=><label class="slide">
  <span>{label}</span><output>{value}{unit==='°'?unit:' '+unit}</output>
  <input aria-label={label} aria-valuetext={value+unit} type="range" min={min} max={max} step={step} value={value} style={{'--percent':(value-min)/(max-min)*100+'%'}} onInput={e=>onChange(e.currentTarget.valueAsNumber)}/>
</label>
export const Switch=({value,label,onChange})=><button type="button" class="switch" role="switch" aria-label={label} aria-checked={value} onClick={()=>onChange(!value)}><span>{label}</span><i/></button>
export const Meter=({max,value,label})=><div class="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}><i style={{width:value/max*100+'%'}}/></div>

const paint=x=>!x?'currentColor':x==='none'||x.startsWith('#')?x:'var(--'+x+')'
export const Scene=({box,alt,children})=><div class="scene"><svg viewBox={box.join(' ')} role="img" aria-label={alt}>{children}</svg></div>
export const Line=({a,b,stroke,width})=><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={paint(stroke)} stroke-width={width}/>
export const Polyline=({points,stroke,width})=><polyline points={points.map(p=>p.join(',')).join(' ')} stroke={paint(stroke)} stroke-width={width} fill="none"/>
export const Path=({d,stroke,width,fill='none'})=><path d={d} stroke={stroke?paint(stroke):fill==='none'?'currentColor':'none'} stroke-width={width} fill={paint(fill)}/>
export const Group=({transform,children})=><g transform={transform?'matrix('+transform.join(' ')+')':undefined}>{children}</g>
export const Circle=({at,r,fill='none',stroke,width})=><circle cx={at[0]} cy={at[1]} r={r} fill={paint(fill)} stroke={paint(stroke)} stroke-width={width}/>
export const Dot=({at,r,fill})=><circle cx={at[0]} cy={at[1]} r={r} fill={paint(fill)} stroke="none"/>
export const Label=({at,anchor='middle',fill,children})=><text x={at[0]} y={at[1]} text-anchor={anchor} fill={paint(fill)} stroke="none">{children}</text>

// Inspect keeps identity in the source collection, never in the displayed index.
export function useInspect(data,key,{fallback}={}){
 const [hover,point]=useState(null), [pinned,pin]=useState(null)
 const display=data.find(o=>o[key]===(pinned??hover??fallback))??data[0]
 return {key,pinned,display,current:display[key],hover,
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
export function LineChart({data,title,x,y,unit,inspect:a}){
 const area=useRef(null),size=useWidth(area),{skin}=useContext(System)
 const [kbd,keyMode]=useState(false)
 const compact=size<415, h=compact?184:skin===2?202:221
 const vals=data.flatMap(d=>y.map(k=>d[k])).filter(Number.isFinite), lo=Math.min(...vals), hi=Math.max(...vals)
 const step=Math.max(1,Math.ceil((hi-lo)/20))*5
 const bottom=Math.floor(lo/step)*step, top=Math.ceil(hi/step)*step+Number(hi===lo)*step
 const ticks=Array.from({length:1+Math.round((top-bottom)/step)},(_,i)=>top-i*step)
 const left=compact?27:37,right=size-(compact?17:25),low=h-29,high=13
 const X=i=>left+(right-left)*i/Math.max(1,data.length-1)
 const Y=v=>low-(v-bottom)/(top-bottom)*(low-high)
 const names=data.map(d=>d[x]), idx=names.indexOf(a.current),row=a.display
 const active=a.pinned!=null||a.hover!=null||kbd
 const at=e=>cycle(names,Math.round(((e.clientX-area.current.getBoundingClientRect().left)-left)/(right-left)*(data.length-1)),0)
 function keys(e){
   const dir=({ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1,Home:-100,End:100})[e.key]
   if(dir){e.preventDefault();const dest=cycle(names,idx,dir);a.clear();a.point(dest);keyMode(true)}
   if(e.key==='Enter'||e.key===' '){e.preventDefault();a.toggle(a.current)}
   if(e.key==='Escape'){a.clear();keyMode(false)}
 }
 return <figure class="plot">
  <figcaption>
   <strong>{title}</strong>
   <div class="legend">{y.map((series,i)=><span key={series} class={'s'+i}><i/>{series}<b>{nfmt(row[series])}</b><small>{unit}</small></span>)}</div>
  </figcaption>
  <div class="chart" ref={area} style={{height:h}} tabIndex={0} role="slider" aria-label={title+'，方向键查值，回车固定，Esc 取消'} aria-valuemin={1} aria-valuemax={data.length} aria-valuenow={idx+1}
    aria-valuetext={[row[x],...y.map(k=>k+(row[k]==null?'缺测':row[k]+unit))].join('，')}
    onKeyDown={keys} onBlur={()=>{keyMode(false);a.point(null)}}
    onPointerMove={e=>{if(e.pointerType!=='touch'&&a.pinned==null)a.point(at(e))}}
    onPointerLeave={()=>{if(!kbd)a.point(null)}}
    onClick={e=>{keyMode(false);a.toggle(at(e))}}>
   <svg width="100%" height={h} aria-hidden="true">
    {ticks.map(v=><g key={v}><line class="axis" x1={left} x2={right} y1={Y(v)} y2={Y(v)} /><text class="tick" x={left-10} y={Y(v)+4} text-anchor="end">{v}</text></g>)}
    {skin===2&&names.map((n,i)=><line key={n} class="axis minor" x1={X(i)} x2={X(i)} y1={high} y2={low}/>)}
    <line x1={X(idx)} x2={X(idx)} y1={high} y2={low+2} class={a.pinned!=null?'guide lock':'guide'}/>
    {y.map((key,j)=>{
      const path=data.map((r,i)=>r[key]==null?'':(i&&data[i-1][key]!=null?'L':'M')+X(i)+' '+Y(r[key])).join(' ')
      return <g class={'s'+j} key={key}>
       <path d={path} class="graphline" />
       {data.map((r,i)=>r[key]!=null&&<Glyph key={i} index={j} x={X(i)} y={Y(r[key])} r={3.05} fill="var(--plot-bg)" stroke="var(--series)" width={1.8}/>)}
      </g>
    })}
    {y.map((key,j)=>row[key]!=null&&<g key={key} class={'s'+j}><circle cx={X(idx)} cy={Y(row[key])} r={10} fill="var(--series)" opacity=".135" />
    <Glyph index={j} x={X(idx)} y={Y(row[key])} r={5} fill="var(--series)" stroke="var(--plot-bg)" width={1.55}/></g>)}
    {names.map((v,i)=><text key={v} x={X(i)} y={low+22} text-anchor="middle" class={'tick'+(i===idx?' emphasis':'')}>{v}</text>)}
   </svg>
   {active&&<div aria-hidden="true" class="chart-tip" style={{[idx>=data.length/2?'right':'left']: (idx>=data.length/2?size-X(idx):X(idx))+13, top:3}}>
   <strong>{row[x]}{a.pinned?' · 固定':''}</strong>
   {y.map((k,j)=><div key={k} class={'s'+j}><i/>{k}<b>{row[k]==null?'缺测':row[k]+' '+unit}</b></div>)}</div>}
  </div>
 </figure>
}
export function Table({data,columns,inspect:a,sortable,unit}){
 const {sort,order}=useContext(System), props=columns.map((c,i)=>{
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
   return ((typeof x==='number'?x-y:x.localeCompare(y))*sort.dir)||a.i-b.i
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
 return <div class="table-scroll"><table>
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
