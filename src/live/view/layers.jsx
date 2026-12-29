import {paint} from './scene.jsx'

const finite=Number.isFinite
const fmt=v=>v==null?'缺测':String(v).replace(/^-/,'−')
const round=x=>+x.toPrecision(10)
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
export function Area({rows,lower,upper,band,xAt,Y,index,standalone}){
 const parts=runs(rows,r=>finite(upper(r))&&finite(lower(r))&&(!band||lower(r)<=upper(r)))
 const point=(i,read)=>xAt(i)+','+Y(read(rows[i]))
 return <>
  {parts.map(p=>{
   const top=p.map(i=>point(i,upper)).join(' ')
   const base=p.slice().reverse().map(i=>point(i,lower)).join(' ')
   return <g key={p[0]}>
    <polygon class="la-area" points={top+' '+base}/>
    {standalone&&!band&&<>
      <polyline class="series-line s0" points={top}/>
      {p.filter(i=>p.length===1||i===index).map(i=>
        <circle key={i} class="la-current" r={i===index?5:3.5} cx={xAt(i)} cy={Y(upper(rows[i]))}/>)}
    </>}
    {band&&<><polyline class="la-bound" points={top}/><polyline class="la-bound" points={base}/></>}
    {band&&p.filter(i=>i===index||i===p[0]||i===p.at(-1)).map(i=><g key={i}>
     {(p.length===1||i===index)&&<line class="la-whisker" x1={xAt(i)} x2={xAt(i)} y1={Y(upper(rows[i]))} y2={Y(lower(rows[i]))}/>}
     {[upper,lower].map((f,j)=><circle key={j} cx={xAt(i)} cy={Y(f(rows[i]))} r={i===index?3.5:2.4} class="la-end"/>)}
    </g>)}
   </g>
  })}
 </>
}

export function stackRow(row,fields){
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

export function Bars({rows,y,stack,xAt,Y,col,tone}){
 const count=stack?1:y.length
 const slot=Math.min(72,col*.8/count)
 const w=count===1?Math.min(66,col*.62):slot*.9
 function bar(s,x,offset){
  if(!s)return w<11?null:<text key={offset} class="tick" x={x} y={Y(0)-8} text-anchor="middle">{w>=26?'缺测':'缺'}</text>
  const parts=s.segments.filter(s=>s.value!==0).length
  return <g key={offset}>
    {s.segments.map(({start,end,value,i:j})=>{
     if(!value)return null
     const h=Math.abs(Y(start)-Y(end)),top=Math.min(Y(start),Y(end)),label=fmt(value)
     return <g class={'s'+(j+offset)%6} style={tone?{'--series':paint(tone)}:undefined} key={j}>
      <rect class="la-segment" fill="var(--series)" stroke-width={w>4&&h>2?1:0} x={x-w/2} y={top} width={w} height={h} rx={Math.min(4,w/5,h/5)}/>
      {parts>1&&h>24&&w>=label.length*7+6&&<text class="la-inbar" x={x} y={top+h/2+4} text-anchor="middle">{label}</text>}
     </g>
    })}
    {s.positive===s.negative&&<line class={'s'+offset%6} stroke={tone?paint(tone):'var(--series)'} stroke-width={2} x1={x-w/2} y1={Y(0)} x2={x+w/2} y2={Y(0)}/>}
    {w>fmt(round(s.negative)).length*7+4&&s.positive===0&&s.negative<0&&<text class="barValue" x={x} y={Y(s.negative)+14} text-anchor="middle">{fmt(round(s.negative))}</text>}
    {w>fmt(round(s.positive)).length*7+4&&s.negative===0&&<text class="barValue" x={x} y={Y(s.positive)-8} text-anchor="middle">{fmt(round(s.positive))}</text>}
   </g>
 }
 // A missing value keeps its slot. Adjacent series never trade places.
 return rows.map((r,i)=><g key={i}>{stack?bar(stack[i],xAt(i),0):
   y.map((field,j)=>bar(stackRow(r,[field]),xAt(i)+(j-(count-1)/2)*slot,j))}</g>)
}
export function Dots({groups,rows,xAt,Y,center,index,tone}){
 return groups.map(g=>{
  const first=g[0],cx=xAt(first),cy=Y(center(rows[first]))
  const selected=g.includes(index),overlap=g.length>1
  return <g key={first} style={tone?{'--s0':paint(tone)}:undefined} class={overlap?'la-duplicate':'la-point'} transform={`translate(${cx} ${cy})`}>
    {selected&&<circle class="la-halo" r={overlap?15:10.5}/>}
    <circle class={'la-dot'+(selected||overlap?' la-current':'')} r={overlap?10:5.3}/>
    {overlap&&<text class="la-count" y={4} text-anchor="middle">{g.length}</text>}
   </g>
 })
}
