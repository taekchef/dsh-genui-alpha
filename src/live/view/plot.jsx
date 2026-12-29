import {useMeasure} from './measure.js'
import {useLayoutEffect, useRef, useState} from 'preact/hooks'
import {paint} from './scene.jsx'
import {Area, Bars, Dots, stackRow} from './layers.jsx'
import {continuousX} from '../catalog.js'

const finite=Number.isFinite
const fmt=v=>v==null?'缺测':String(v).replace(/^-/,'−')
// Keep neighbouring ticks distinct even when the scale has a large offset.
const compactNumber=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumSignificantDigits:16})
export function short(v){
  const raw=fmt(v)
  if(raw.length<=7)return raw
  const label=fmt(Math.abs(v)>=1e4?compactNumber.format(v):v.toExponential())
  return label.length<raw.length?label:raw
}
const clamp=(v,max)=>Math.max(0,Math.min(max,v))
export function axis(values,domain,count=5){
  let min=Math.min(...values),max=Math.max(...values)
  if(min===max){
    const pad=Math.max(1,Math.abs(min)*.1)
    min-=pad;max+=pad
  }
  const [start,end]=domain??[min,max]
  const target=(end-start)/count
  const scale=10**Math.floor(Math.log10(target))
  const whole=!domain&&values.every(Number.isInteger)
  const steps=whole&&scale===1?[1,2,5,10]:[1,2,2.5,5,10]
  const step=Math.max(whole?1:0,scale*steps.find(t=>t*scale>=target))
  const lo=domain?start:Math.floor(start/step+1e-9)*step,hi=domain?end:Math.ceil(end/step-1e-9)*step
  if(!(step>0&&finite(hi-lo)&&lo<hi))throw Error('图表数值超出可绘制范围')
  const first=Math.ceil(lo/step-1e-9)
  const ticks=[]
  for(let i=0;i<count+2;i++){
    const n=(first+i)*step
    if(n>hi+step*1e-9)break
    const clean=Number(n.toPrecision(12))
    ticks.push(Math.abs(clean-n)<step*1e-6?clean:n)
  }
  return {lo,hi,ticks}
}

// Cache measured tick widths for this isolated document. Repeated inspection
// of the same series should not remeasure hundreds of labels per pointer move.
let metrics
const widths=new Map()
function textWidth(text,font){
  metrics??=document.createElement('canvas').getContext('2d')
  if(!metrics)return Array.from(text).length*12
  const key=font+'|'+text
  if(!widths.has(key)){
    if(widths.size>=1024)widths.clear()
    metrics.font=font
    widths.set(key,Math.ceil(metrics.measureText(text).width))
  }
  return widths.get(key)
}
// Reserve the last label before thinning the middle. The scale and hit
// positions always use the complete set, including gaps and skipped labels.
function tickLabels(ticks,width,height,px,temporal,font){
  const labels=ticks.filter(([,x])=>x>=0&&x<=width).sort((a,b)=>a[1]-b[1]).map(([v,x])=>{
    const chars=Array.from(v)
    const text=!temporal&&chars.length>12?chars.slice(0,11).join('')+'…':v
    const half=Math.max(7,textWidth(text,font)/2+1)
    const at=Math.min(width-half-2,Math.max(half+2,x))
    return {at,text,left:at-half,right:at+half,current:Math.abs(x-px)<.5}
  })
  let edge=0
  const last=labels.at(-1)
  return labels.map(({at,text,left,right,current},i)=>{
    if(left<edge||i>0&&i<labels.length-1&&right+9>last.left)return null
    edge=right+9
    return <text key={i} x={at} y={height-5} text-anchor="middle" class={current?'tick current':'tick'}>{text}</text>
  })
}

function Line({rows,y,xAt,Y,index,mark,points}){
  const allowed=mark.where&&new Set(mark.where)
  return y.map((field,j)=>{
    const include=v=>finite(v)&&(!allowed||allowed.has(v))
    const path=rows.map((r,i)=>!include(r[field])?'':
      (i&&include(rows[i-1][field])?'L':'M')+xAt(i)+' '+Y(r[field])).join(' ')
    return <g key={field} class={'s'+j%6} style={mark.tone?{'--series':paint(mark.tone)}:undefined}>
      <path class="series-line" d={path}/>
      {rows.map((r,i)=>{
        if(!include(r[field]))return null
        const x=xAt(i),value=Y(r[field]),radius=(index===i?5.5:2.8)*(j%2 ? .86 : 1)
        // Preserve isolated readings and gap boundaries, but let closely
        // spaced curves cross without one marker hiding another.
        if(i!==index){
          const prev=include(rows[i-1]?.[field]),next=include(rows[i+1]?.[field])
          if(!points&&prev&&next)return null
          if(prev&&next&&y.some(k=>k!==field&&include(r[k])&&Math.abs(Y(r[k])-value)<9))return null
        }
        const props={stroke:'var(--surface)','stroke-width':index===i?2:1,fill:'var(--series)'}
        return j%2?<rect key={i} x={x-radius} y={value-radius} width={radius*2} height={radius*2}
          transform={'rotate(45 '+x+' '+value+')'} {...props}/>:
          <circle key={i} cx={x} cy={value} r={radius} {...props}/>
      })}
    </g>
  })
}

function groupsOf(rows,x,center,allowed){
  const byPoint=new Map()
  rows.forEach((r,i)=>{
    const v=center(r)
    if(!finite(v)||(allowed&&!allowed.has(v)))return
    const id=x(r,i)+'|'+v
    if(!byPoint.has(id))byPoint.set(id,[])
    byPoint.get(id).push(i)
  })
  return [...byPoint.values()]
}

const ink=i=>i%6?{'--s0':'var(--s'+(i%6)+')'}:undefined

export function Chart({
  x,y,data:rows,xType,timeZone='UTC',unit='',inspect:a,marks,title,alt,label,yDomain,xDomain,values:plain,height:requested
}){
  const ref=useRef(),[width,size]=useState(540),[cursor,move]=useState(null)
  const [font,setFont]=useState('600 12px sans-serif')
  const drag=useRef(null)
  useMeasure(ref,el=>{
    size(Math.max(64,el.clientWidth))
    setFont('600 12px '+getComputedStyle(el).fontFamily)
  })
  const layer=name=>marks.find(m=>m.tag===name)?.fields
  const bar=layer('BarMark'),area=layer('AreaMark'),dot=layer('DotMark'),line=layer('LineMark')
  // Keep actual distances between numerical samples, for both plotting and
  // hit-testing. Anonymous series positions and bar slots are categories.
  const quantitative=continuousX(xType,bar,x,rows)
  const scatter=dot&&quantitative&&!line&&!bar
  const areas=marks.filter(m=>m.tag==='AreaMark').map(m=>m.fields)
  const bands=areas.filter(f=>f.lower!=null)
  const bounds=[...new Set(bands.flatMap(f=>[f.lower,f.upper]))].filter(k=>!y.includes(k))
  const columns=marks.filter(m=>m.tag==='BarMark')
  const stack=columns.some(m=>m.fields.stack)?rows.map(r=>stackRow(r,y)):[]
  const raw=!bar||line||area||dot||columns.some(m=>!m.fields.stack)
  const values=raw?rows.flatMap(r=>y.map(name=>r[name])).filter(finite):[]
  if(bar||areas.length>bands.length)values.push(0)
  for(const s of stack)if(s)values.push(s.negative,s.positive)
  for(const row of rows)for(const key of bounds)if(finite(row[key]))values.push(row[key])
  const rules=marks.filter(m=>m.tag==='RuleY'||m.tag==='RuleX')
  const guides=[]
  for(const m of rules)(m.tag==='RuleX'?guides:values).push(m.fields.value)
  const vertical=axis(values.length?values:[0],yDomain)
  const clipped=yDomain&&values.some(v=>v<vertical.lo||v>vertical.hi)
  const compact=width<410,height=Math.max(160,Math.min(640,requested??(compact?214:238)))
  const left=Math.min(Math.max(24,width-70),Math.max(28,...vertical.ticks.map(t=>textWidth(short(t),font)+13)))
  const right=width-(bar?4:22),high=bar?22:16,low=height-(bar?36:31)
  const horizontal=quantitative?axis(rows.map(r=>r[x]).concat(guides),xDomain,compact?3:5):null
  const guideClipped=horizontal&&guides.some(n=>n<horizontal.lo||n>horizontal.hi)
  let col=(right-left)/Math.max(1,rows.length-(bar?0:1))
  let insetX=0
  if(quantitative&&bar){
    // Reserve half a group on each edge. Irregularly spaced samples still
    // share the same coordinate system as their reference lines.
    const sorted=rows.map(r=>r[x]).sort((a,b)=>a-b)
    for(let i=1;i<sorted.length;i++){
      const gap=sorted[i]-sorted[i-1]
      if(gap>0)col=Math.min(col,(right-left)*gap/(horizontal.hi-horizontal.lo+gap))
    }
    insetX=col/2
  }
  const xPos=n=>left+insetX+(right-left-2*insetX)*(n-horizontal.lo)/(horizontal.hi-horizontal.lo)
  const xAt=i=>quantitative?xPos(rows[i][x]):rows.length===1?(left+right)/2:left+col*(i+(bar?.5:0))
  const ruleX=n=>quantitative?xPos(n):xAt(rows.findIndex(r=>r[x]===n))
  const Y=n=>low-(n-vertical.lo)*(low-high)/(vertical.hi-vertical.lo)
  let time,zone=timeZone
  if(xType==='time'){
    const second=rows.some(r=>r[x]%60000)?'2-digit':undefined
    const fractionalSecondDigits=rows.some(r=>r[x]%1000)?3:undefined
    const format=timeZone=>new Intl.DateTimeFormat('zh-CN',{timeZone,year:'numeric',month:'2-digit',
      day:'2-digit',hour:'2-digit',minute:'2-digit',second,fractionalSecondDigits,hourCycle:'h23'})
    try{time=format(zone)}catch{zone='UTC';time=format(zone)}
  }
  const fromX=v=>time?(Math.abs(v)<=8640000000000000?time.format(v):'时间超出范围'):fmt(v)
  const ticks=quantitative&&!time?horizontal.ticks.map(t=>[short(t),xPos(t)]):
    rows.map((r,i)=>[fromX(r[x]),xAt(i)])
  if(time){
    const [day,clock]=ticks[0][0].split(' ')
    if(clock&&ticks.every(([text])=>text.startsWith(day+' ')))for(const tick of ticks)tick[0]=tick[0].slice(day.length+1)
    else if(clock){
      const year=day.split('/')[0]+'/'
      const sameYear=ticks.every(([text])=>text.startsWith(year))
      const sameTime=ticks.every(([text])=>text.endsWith(' '+clock))
      for(const tick of ticks){
        if(sameYear)tick[0]=tick[0].slice(year.length)
        if(sameTime)tick[0]=tick[0].split(' ')[0]
      }
    }
  }
  const keys=rows.map(r=>r[a.key])
  // A linked selection may belong to a different subset of the same data.
  // Neither an absent key nor an idle chart selects the first row.
  const selected=keys.indexOf(a.current),keyboard=keys.indexOf(cursor)
  const index=keyboard>=0?keyboard:selected
  const pinned=a.pinned!=null,active=index>=0&&(pinned||a.hover!=null||keyboard>=0)
  const fixed=pinned&&index===selected
  const panel=useRef()
  useMeasure(panel,el=>el.toggleAttribute('data-scroll',el.scrollHeight>el.clientHeight+1),[active,fixed])
  const current=Math.max(0,index)
  const row=rows[index],px=row?xAt(index):0
  const labels=tickLabels(ticks,width,height,row?px:NaN,!!time,font)
  // Draw and hit-test exactly the same points, including per-layer filters.
  const dots=new Map(),activeY=new Set()
  const xKey=quantitative?r=>r[x]:(_,i)=>i
  let group
  for(const {tag,fields} of marks)if(tag==='DotMark'){
    const allowed=fields.where&&new Set(fields.where)
    dots.set(fields,y.map(field=>{
      const center=r=>r[field],groups=groupsOf(rows,xKey,center,allowed)
      const hit=groups.find(g=>g.includes(index))
      if(hit){
        activeY.add(center(row))
        if(!group||group.length<hit.length)group=hit
      }
      return {center,groups}
    }))
  }
  const overlap=group?.length>1?'同点 '+(group.indexOf(index)+1)+' / '+group.length:''

  function locate(e,cycle){
    const box=ref.current.getBoundingClientRect()
    const x=e.clientX-box.left,y=e.clientY-box.top
    if(!quantitative)return clamp(Math.round((x-xAt(0))/col),rows.length-1)
    if(!scatter){
      let nearest=0
      for(let i=1;i<rows.length;i++)
        if(Math.abs(xAt(i)-x)<Math.abs(xAt(nearest)-x))nearest=i
      return nearest
    }
    let best=38**2,match
    for(const series of dots.values())for(const {groups,center} of series)for(const g of groups){
      const dist=(xAt(g[0])-x)**2+(Y(center(rows[g[0]]))-y)**2
      if(dist<=best){best=dist;match=g}
    }
    if(!match)return -1
    if(cycle&&match.length>1&&pinned&&match.includes(selected))return match[(match.indexOf(selected)+1)%match.length]
    return match[0]
  }
  // A tap still uses click. Only take over a horizontal drag. The browser
  // owns vertical scrolling and pinching, including their pointercancel.
  function start(e){
    if(drag.current?.scrub)cancel()
    drag.current=e.pointerType==='touch'&&e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null
  }
  function cancel(){
    if(drag.current?.scrub){move(null);a.leave()}
    drag.current=null
  }
  function reveal(e){
    if(e.pointerType==='touch'){
      const d=drag.current
      if(d?.id!==e.pointerId)return
      if(!d.scrub){
        const dx=Math.abs(e.clientX-d.x),dy=Math.abs(e.clientY-d.y)
        if(Math.max(dx,dy)<6)return
        if(dx<=dy){drag.current=null;return}
        d.scrub=true
      }
      const key=keys[locate(e,false)]??null
      move(key)
      if(!pinned)a.point(key)
      return
    }
    if(pinned)return
    const i=locate(e,false)
    move(null)
    a.point(i<0?null:keys[i])
  }
  function finish(e){
    const d=drag.current
    if(d?.id!==e.pointerId)return
    drag.current=null
    if(!d.scrub)return
    const key=keys[locate(e,false)]
    if(key!=null&&a.pinned!==key)a.toggle(key)
    else a.leave()
    move(null)
    // Some touch devices also dispatch click after pointerup.
    drag.current={done:true}
  }
  function click(e){
    if(drag.current?.done&&e.detail)return
    const i=locate(e,true)
    move(null)
    if(i>=0)a.toggle(keys[i])
    else a.clear()
  }
  function navigate(e){
    if(e.key==='Escape'){move(null);a.clear();return}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();a.toggle(keys[current]);move(null);return}
    const delta=({ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,Home:-rows.length,End:rows.length})[e.key]
    if(Number.isFinite(delta)){
      e.preventDefault()
      const key=keys[clamp(current+delta,rows.length-1)]
      move(key)
      if(!pinned)a.point(key)
    }
  }
  function draw({tag,fields},i){
    switch(tag){
      case 'LineMark':return <Line key={i} {...{rows,y,xAt,Y,index}} mark={fields} points={col>=32&&rows.length<=10&&y.length<=3}/>
      case 'AreaMark':{
        const band=fields.lower!=null
        const lower=band?r=>r[fields.lower]:()=>0
        return (band?[fields.upper]:y).map((key,j)=><g key={i+'-'+j} style={ink(band?bands.indexOf(fields):j)}>
          <Area {...{rows,xAt,Y,lower,band,index}} upper={r=>r[key]} standalone={!line&&!dot}/>
        </g>)
      }
      case 'BarMark':return <Bars key={i} {...{rows,y,xAt,Y,col}} stack={fields.stack?stack:null} tone={fields.tone}/>
      case 'DotMark':return dots.get(fields).map((points,j)=><g key={i+'-'+j} style={ink(j)}>
        <Dots {...{rows,xAt,Y,index}} {...points} tone={fields.tone}/>
      </g>)
      case 'RuleY':return <line key={'rule'+i} class="rule" x1={left} x2={right} y1={Y(fields.value)} y2={Y(fields.value)}/>
      case 'RuleX':return <line key={'rule'+i} class="rule" x1={ruleX(fields.value)} x2={ruleX(fields.value)} y1={high} y2={low}/>
    }
  }
  const read=v=>finite(v)?fmt(v)+(unit&&unit!=='%'?' ':'')+unit:'缺测'
  const identified=scatter&&typeof a.key==='string'&&a.key!==x
  const position=r=>identified?r[a.key]:scatter?String(x)+' '+fromX(r[x]):fromX(r[x])
  const describe=r=>[position(r),...(identified?[String(x)+' '+fromX(r[x])]:[]),
    ...y.concat(bounds).map(k=>k+read(r[k])),...(overlap?[overlap]:[]),
    ...(pinned&&selected>=0?['已固定 '+position(rows[selected])]:[])].join('，')
  // Keep the scale readable on the left and leave a gap beside the active point.
  const onLeft=px>width/2
  const inset=onLeft&&px-left>=146?left:0
  const room=Math.max(134,(onLeft?px-inset:width-px)-12)
  const tip={'--tip-limit':Math.min(260,room,width)+'px','--tip-left':onLeft?inset+'px':'auto'}
  const tone=(line||bar||(dots.size===1&&dot))?.tone
  const color=tone?{'--series':paint(tone)}:undefined
  const sample=line?<svg width="20" height="8" aria-hidden="true"><path d="M1 4H19" class="line-key"/></svg>:<i class={bar||area?'block-key':''}/>
  const named=(!plain||!!label)&&(y.length!==1||title!==y[0]||bands.length>0||rules.length>0)
  const showLegend=named||bands.length>0||rules.length>0||unit
  // A narrow plot can reuse its legend row without covering the drawing.
  // Preserve extra legend keys. Measure the actual text, including units
  // and the space needed for the close button, before switching positions.
  const inline=compact&&named&&!bands.length&&!rules.length
  useLayoutEffect(()=>{
    const el=panel.current
    if(!el)return
    el.toggleAttribute('data-inline',inline)
    if(inline&&el.scrollWidth>el.clientWidth+1)el.removeAttribute('data-inline')
  })
  return <figure class={'plot la-plot'+(inline?' compact-legend':'')}>
    {(title||showLegend)&&<figcaption>
      {title&&<strong>{title}</strong>}
      {showLegend&&<div class="legend">
        {named&&y.map((k,j)=><span class={'s'+j%6} style={color} key={k}>{sample}{k}
          {y.length===1&&unit&&<span class="plot-unit">{unit}</span>}
        </span>)}
        {bands.map(({lower,upper},i)=><span key={'bound'+i}><b class="la-key" style={ink(i)}/>{lower} 至 {upper}</span>)}
        {unit&&(!named||y.length>1)&&<span class="plot-unit">{unit}</span>}
        {rules.map(({tag,fields:f},i)=><span class="rule-key" key={'rule'+i}>
          <svg width="18" height="12" aria-hidden="true"><path d={tag==='RuleX'?'M9 0V12':'M0 6H18'} class="rule"/></svg>
          {f.label||'参考线'}{!f.label?.includes(String(f.value))&&' '+(tag==='RuleX'?fromX(f.value):fmt(f.value))}
        </span>)}
      </div>}
    </figcaption>}
    <div class="chart-box">
      <div ref={ref} class="chart" tabIndex={0} role="slider" aria-valuemin={1}
        aria-valuemax={rows.length} aria-valuenow={current+1}
        aria-label={(alt||title||label||'图表')+'，方向键逐条查看，回车固定，Esc 取消'}
        aria-valuetext={describe(rows[current])}
        onPointerDown={start} onPointerMove={reveal} onPointerUp={finish} onPointerCancel={cancel}
        onClick={click} onPointerLeave={e=>{if(e.pointerType!=='touch'&&cursor==null)a.leave()}}
        onKeyDown={navigate} onBlur={()=>{move(null);a.leave()}}>
        <svg width="100%" height={height} aria-hidden="true">
          {row&&bar&&<rect x={px-col*.45} y={high-19} width={col*.9} height={low-high+34} rx={8}
            fill="var(--selected)" stroke={fixed?'var(--accent)':'none'}/>}
          {vertical.ticks.map((n,i)=><g key={i}>
            <line x1={left} x2={right} y1={Y(n)} y2={Y(n)} class={'axis'+(n===0?' zero':'')}/>
            <text x={left-9} y={Y(n)+4} class="tick" text-anchor="end">{short(n)}</text>
          </g>)}
          {row&&!bar&&<line class={'guide'+(fixed?' pinned':'')} x1={px} x2={px} y1={high} y2={low}/>}
          {row&&scatter&&[...activeY].map(v=><line key={v} class="guide" x1={left} x2={right} y1={Y(v)} y2={Y(v)}/>)}
          <svg y={high-16} height={low-high+32} overflow="hidden">
            <g transform={'translate(0 '+(16-high)+')'}>{rules.map(draw)}{marks.map((m,i)=>rules.includes(m)?null:draw(m,i))}</g>
          </svg>
          {pinned&&selected>=0&&!fixed&&<line class="guide pinned" x1={xAt(selected)} x2={xAt(selected)} y1={high} y2={low}/>}
          {labels}
        </svg>
      </div>
      {active&&<div ref={panel} class={'chart-tip'+(fixed?' fixed':'')} style={tip}>
        <strong>{position(row)}{overlap&&' · '+overlap}
          {fixed&&<button type="button" aria-label="取消固定" title="取消固定" onClick={()=>{a.clear();move(null);ref.current.focus({preventScroll:true})}}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          </button>}
        </strong>
        {identified&&<div><span>{String(x)}</span><b>{fromX(row[x])}</b></div>}
        {y.map((k,j)=><div key={k} class={'s'+j%6} style={color}>{sample}<span>{k}</span><b>{read(row[k])}</b></div>)}
        {bounds.map(k=><div key={k}><span>{k}</span><b>{read(row[k])}</b></div>)}
      </div>}
    </div>
    {(clipped||guideClipped||time)&&<div class="la-hint">
      {time&&<span>{timeZone!==zone?'时区不支持，已改用 ':''}{zone}</span>}
      {clipped&&<span>部分数值超出纵轴范围。</span>}
      {guideClipped&&<span>部分参考线超出横轴范围。</span>}
    </div>}
  </figure>
}
