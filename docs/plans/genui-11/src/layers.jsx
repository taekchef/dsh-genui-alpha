// Fixed study visualizations use Plot's shared data, key and layer contracts.
// AreaMark is a child declaration, consumed by Plot, not a DOM component.
import {Fragment} from 'preact'
import {useRef, useState, useLayoutEffect} from 'preact/hooks'

export function AreaMark(){return null}

const finite=Number.isFinite
const fmt=v=>v==null?'缺测':String(v).replace(/^-/,'−')
const round=x=>+x.toPrecision(10)
const axis=(input,count)=>{
 let min=Math.min(...input),max=Math.max(...input)
 if(min===max){min-=1;max+=1}
 const target=(max-min)/count
 const scale=10**Math.floor(Math.log10(target))
 const step=scale*[1,2,2.5,5,10].find(t=>t*scale>=target)
 const lo=Math.floor(min/step)*step,hi=Math.ceil(max/step)*step
 return {lo,hi,ticks:Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>round(lo+i*step))}
}
// Separate runs are important. Neither an area nor its boundaries bridge missing readings.
function runs(data,accept){
 const result=[]
 let group=null
 data.forEach((r,i)=>{
  if(!accept(r)){group=null;return}
  if(!group){group=[];result.push(group)}
  group.push(i)
 })
 return result
}
function Area({rows,lower,upper,band,xAt,Y,center,line,index}){
 const parts=runs(rows,r=>finite(upper(r))&&finite(lower(r))&&(!band||lower(r)<=upper(r)))
 const point=(i,read)=>xAt(i)+','+Y(read(rows[i]))
 return <>
  {parts.map(p=>{
   const top=p.map(i=>point(i,upper)).join(' ')
   const base=p.slice().reverse().map(i=>point(i,lower)).join(' ')
   return <g key={p[0]}>
    <polygon class="la-area" points={top+' '+base}/>
    {band&&<><polyline class="la-bound" points={top}/><polyline class="la-bound" points={base}/></>}
    {band&&p.map(i=><g key={i}>
     {(p.length===1||i===index)&&<line class="la-whisker" x1={xAt(i)} x2={xAt(i)} y1={Y(upper(rows[i]))} y2={Y(lower(rows[i]))}/>}
     {[upper,lower].map((f,j)=><circle key={j} cx={xAt(i)} cy={Y(f(rows[i]))} r={i===index?3.5:2.4} class="la-end"/>)}
    </g>)}
   </g>
  })}
  {line&&runs(rows,r=>finite(center(r))).map(p=><polyline key={p[0]} class="la-line" points={p.map(i=>point(i,center)).join(' ')}/>)}
  {line&&rows.map((r,i)=>finite(center(r))&&<circle key={i} class={'la-center'+(index===i?' la-current':'')} cx={xAt(i)} cy={Y(center(r))} r={index===i?5.6:3.6}/>)}
 </>
}

function stackRow(row,fields){
 if(!fields.every(f=>finite(row[f])))return null
 let positive=0,negative=0
 const segments=fields.map((name,i)=>{
   const value=row[name],start=value<0?negative:positive
   if(value<0)negative+=value
   else positive+=value
   return {start,end:start+value,value,i}
 })
 return {segments,negative,positive}
}

function Bars({stack,xAt,Y,col}){
 const w=Math.min(66,col*.62)
 return stack.map((s,i)=>{
  const x=xAt(i)
  if(!s)return <text key={i} class="tick" x={x} y={Y(0)-8} text-anchor="middle">缺</text>
  return <g key={i}>
    {s.segments.map(({start,end,value,i:j})=>{
     if(!value)return null
     const h=Math.abs(Y(start)-Y(end)),top=Math.min(Y(start),Y(end)),label=fmt(value)
     return <g class={'la-s'+(j%2)} key={j}>
      <rect class="la-segment" x={x-w/2} y={top} width={w} height={h} rx={2.5}/>
      {h>24&&w>=label.length*7+6&&<text class="la-inbar" x={x} y={top+h/2+4} text-anchor="middle">{label}</text>}
     </g>
    })}
    {s.positive===s.negative&&<line stroke="var(--s0)" stroke-width={2} x1={x-w/2} y1={Y(0)} x2={x+w/2} y2={Y(0)}/>}
    {s.negative===0&&<text class="barValue" x={x} y={Y(s.positive)-8} text-anchor="middle">{fmt(round(s.positive))}</text>}
   </g>
 })
}
function Dots({groups,rows,xAt,Y,center,index}){
 return groups.map(g=>{
  const first=g[0],cx=xAt(first),cy=Y(center(rows[first]))
  const selected=g.includes(index),overlap=g.length>1
  return <g key={first} class={overlap?'la-duplicate':'la-point'} transform={`translate(${cx} ${cy})`}>
    {selected&&<circle class="la-halo" r={overlap?15:10.5}/>}
    <circle class={'la-dot'+(selected||overlap?' la-current':'')} r={overlap?10:5.3}/>
    {overlap&&<text class="la-count" y={4} text-anchor="middle">{g.length}</text>}
   </g>
 })
}
export function ExtraPlot({x,y,unit='',data:rows,inspect:a,title,area,dot,bar,line}){
 const ref=useRef(),[width,size]=useState(560),[kbd,keyMode]=useState(false)
 useLayoutEffect(()=>{
  const el=ref.current
  if(!el)return
  const measure=()=>size(Math.max(180,Math.round(el.clientWidth)))
  measure()
  const observer=new ResizeObserver(measure);observer.observe(el)
  return ()=>observer.disconnect()
 },[!!rows.length])
 const isDot=!!dot&&!area&&!bar, isBar=!!bar
 const band=!!(area?.lower&&area?.upper)
 const center=r=>r[y[0]],lower=r=>band?r[area.lower]:0,upper=r=>band?r[area.upper]:center(r)
 const stack=isBar?rows.map(r=>stackRow(r,y)):[]
 const values=isBar?stack.flatMap(s=>s?[s.negative,s.positive]:[]):rows.flatMap(r=>area?[lower(r),upper(r),center(r)]:[center(r)]).filter(finite)
 const Xs=isDot?rows.map(r=>r[x]).filter(finite):[]
 if(!rows.length||!values.length||isDot&&!Xs.length)return <figure class="empty"><b>{title}</b>没有可绘制的记录。</figure>

 const Yaxis=axis(values,5)
 const compact=width<410, height=compact?216:246
 const left=compact?32:40,right=width-(isBar?6:22),top=24,bottom=height-31
 const xAxis=isDot?axis(Xs,compact?4:6):null
 const col=(right-left)/Math.max(1,rows.length-(isBar?0:1))
 const xPos=v=>left+(right-left)*(v-xAxis.lo)/(xAxis.hi-xAxis.lo)
 const xAt=i=>isDot?xPos(rows[i][x]):left+col*(i+(isBar?.5:0))
 const Y=n=>bottom-(n-Yaxis.lo)*(bottom-top)/(Yaxis.hi-Yaxis.lo)
 const ticks=isDot?xAxis.ticks.map(n=>[n,xPos(n)]):rows.map((r,i)=>[r[x],xAt(i)])
 const index=Math.max(0,rows.findIndex(r=>r[a.key]===a.current)),row=rows[index]
 const keys=rows.map(r=>r[a.key]),pinned=a.pinned!=null,active=pinned||a.hover!=null||kbd
 const groups=[]
 if(isDot){
  const byPoint=new Map()
  rows.forEach((r,i)=>{
   if(!finite(r[x])||!finite(center(r)))return
   const id=r[x]+'|'+center(r)
   if(!byPoint.has(id)){const g=[];byPoint.set(id,g);groups.push(g)}
   byPoint.get(id).push(i)
  })
 }
 const group=isDot?groups.find(g=>g.includes(index)):null
 const multiple=group?.length>1
 function locate(e,cycle){
  const box=ref.current.getBoundingClientRect()
  const px=e.clientX-box.left,py=e.clientY-box.top
  if(!isDot)return Math.max(0,Math.min(rows.length-1,Math.round((px-xAt(0))/col)))
  let best=Infinity,match
  groups.forEach(g=>{
   const d=(xAt(g[0])-px)**2+(Y(center(rows[g[0]]))-py)**2
   if(d<best){best=d;match=g}
  })
  if(!match||best>38**2)return -1
  if(cycle&&match.length>1&&pinned&&match.includes(index))return match[(match.indexOf(index)+1)%match.length]
  return match[0]
 }
 function reveal(e){
   if(pinned||e.pointerType==='touch')return
   const i=locate(e,false)
   keyMode(false);a.point(i<0?null:keys[i])
 }
 function click(e){
   const i=locate(e,true)
   keyMode(false)
   if(i>=0)a.toggle(keys[i])
   else a.clear()
 }
 function onKeyDown(e){
  if(e.key==='Escape'){keyMode(false);a.clear();return}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();a.toggle(keys[index]);return}
  const delta=({ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,Home:-rows.length,End:rows.length})[e.key]
  if(delta){
   e.preventDefault();a.clear();a.point(keys[Math.min(rows.length-1,Math.max(0,index+delta))]);keyMode(true)
  }
 }
 const short=v=>finite(v)?fmt(v)+(unit==='%'?'':' ')+unit:'缺测'
 const description=[row[a.key],...(isDot?[x+' '+row[x]]:[]),...y.map(k=>k+short(row[k])),...(band?[area.lower+short(lower(row)),area.upper+short(upper(row))]:[]),...(multiple?['同位置还有 '+group.filter(i=>i!==index).map(i=>keys[i]).join('、')]:[]),...(pinned?['已固定']:[])].join('，')
 const px=xAt(index),tipLeft=Math.max(1,Math.min(width-147,px+(px>width/2?-162:16)))
 return <figure class="plot la-plot">
  <figcaption>
   <strong>{title}</strong>
   <div class="legend">
    {y.map((k,j)=><span class={'s'+j} key={k}><i/>{k} <b>{short(row[k])}</b></span>)}
    {band&&<span><b class="la-key"/>{area.lower} 至 {area.upper}</span>}
   </div>
  </figcaption>
  <div ref={ref} class="chart la-chart" tabIndex={0} role="slider" aria-valuemin={1} aria-valuemax={rows.length} aria-valuenow={index+1}
    aria-label={title+'，方向键逐条查看，回车固定或解锁，Esc 取消'} aria-valuetext={description}
    onPointerMove={reveal} onClick={click} onPointerLeave={()=>{if(!kbd)a.point(null)}}
    onKeyDown={onKeyDown} onBlur={()=>{keyMode(false);a.point(null)}}>
   <svg width="100%" height={height} aria-hidden="true">
    {isBar&&<rect x={px-col*.45} y={top-21} width={col*.9} height={bottom-top+25} rx={8} fill="var(--selected)" stroke={pinned?'var(--accent)':'none'}/>}
    {Yaxis.ticks.map(n=><g key={n}><line x1={left} x2={right} y1={Y(n)} y2={Y(n)} class={'axis'+(n===0?' zero':'')}/><text x={left-7} y={Y(n)+4} class="tick" text-anchor="end">{fmt(n)}</text></g>)}
    {isDot&&ticks.map(([v,x])=><line key={v} x1={x} x2={x} y1={top} y2={bottom} class="la-minor"/>)}
    {!isBar&&<line class={'guide'+(pinned?' pinned':'')} x1={px} x2={px} y1={top} y2={bottom}/>}
    {isDot&&finite(center(row))&&<line class={'guide'+(pinned?' pinned':'')} x1={left} x2={right} y1={Y(center(row))} y2={Y(center(row))}/>}
    {area&&<Area {...{rows,xAt,Y,lower,upper,center,line,band,index}}/>}
    {isDot&&<Dots {...{groups,rows,xAt,Y,center,index}}/>}
    {isBar&&<Bars {...{stack,xAt,Y,col}}/>}
    {ticks.map(([n,tickX],i)=><text key={i} x={tickX} y={height-7} text-anchor="middle" class={'tick'+(!isDot&&i===index?' current':'')}>{n}</text>)}
   </svg>
   {active&&<div class="chart-tip" style={{left:tipLeft,top:isDot&&Y(center(row))<height*.44?height-123:1}} aria-hidden="true">
     <strong>{row[a.key]}{pinned?' · 已固定':''}</strong>
     {isDot&&<div>{x}<b>{row[x]}</b></div>}
     {y.map((k,j)=><div key={k} class={'s'+j}><i/>{k}<b>{short(row[k])}</b></div>)}
     {band&&[area.lower,area.upper].map(k=><div key={k}>{k}<b>{short(row[k])}</b></div>)}
   </div>}
  </div>
  <div class="la-hint">
   <span>{multiple?group.map(i=>keys[i]).join('、')+' 重合，连点轮换':pinned?'已固定 '+row[a.key]:'轻点固定，方向键逐条查看'}</span>
   {pinned&&<button type="button" onClick={()=>{a.clear();keyMode(false);ref.current.focus({preventScroll:true})}}>取消固定</button>}
  </div>
 </figure>
}
