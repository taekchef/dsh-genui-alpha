import {useState,useRef,useLayoutEffect} from 'preact/hooks'
import {IntervalMark} from './interval.jsx'
import {useMeasure} from './measure.js'
import {Chart} from './plot.jsx'

const ownRows=data=>data.map(d=>Object.assign(Object.create(null),d))
const display=v=>v==null?<span class="missing" aria-label="缺测" title="缺测">—</span>:String(v).replace(/^-/,'−')

// Keep scrolling inside the table. A linked selection should not scroll the
// chat, and previewing a point should never turn the page.
function expose(el,row){
  if(!row)return
  const box=el.getBoundingClientRect(),target=row.getBoundingClientRect()
  const top=box.top+el.querySelector('thead').offsetHeight
  if(target.top<top)el.scrollTop+=target.top-top
  else if(target.bottom>box.top+el.clientHeight)el.scrollTop+=target.bottom-box.top-el.clientHeight
}
function edges(el){
  el.toggleAttribute('data-left',el.scrollLeft>1)
  el.toggleAttribute('data-right',el.scrollWidth-el.clientWidth-el.scrollLeft>1)
  el.toggleAttribute('data-below',el.scrollHeight-el.clientHeight-el.scrollTop>1)
}
function measureTable(el){
  if(!el?.clientWidth)return
  const extra=el.scrollWidth-el.clientWidth
  const first=el.querySelector('th')?.offsetWidth
  const freeze=extra>1&&first>0&&first<=el.clientWidth*.45
  el.toggleAttribute('data-freeze',freeze)
  el.style.scrollPaddingInlineStart=(freeze?first:0)+'px'
  el.style.scrollPaddingBlockStart=el.querySelector('thead').offsetHeight+'px'
  edges(el)
  const tall=el.scrollHeight>el.clientHeight+1
  el.toggleAttribute('data-tall',tall)
  const tab=extra>1||tall?0:-1
  if(el.tabIndex!==tab)el.tabIndex=tab
}

export function Table({data,columns,inspect:a,sortable,unit,title}){
  const [sort,order]=useState(null)
  const [requested,go]=useState(0)
  const viewport=useRef(),table=useRef(),pointed=useRef(null)
  useMeasure(viewport,measureTable,[!!data.length])
  useMeasure(table,()=>measureTable(viewport.current),[!!data.length,columns.length])
  const pages=Math.ceil(data.length/50), page=Math.max(0,Math.min(requested,pages-1))
  useLayoutEffect(()=>{if(page!==requested)go(page)},[page,requested])
  useLayoutEffect(()=>{if(viewport.current)viewport.current.scrollTop=0},[page,sort])
  const rows=ownRows(data).map((row,i)=>({row,i}))
  const headers=columns.map((column,i)=>{
    const name=typeof column==='string'?column:column.name
    const numeric=rows.some(({row})=>Number.isFinite(row[name]))
    const suffix=column.unit??(numeric&&name!==a?.key?unit:undefined)
    return {name,i,numeric,suffix}
  })
  if(sortable&&sort&&headers.some(h=>h.name===sort.name)){
    rows.sort((a,b)=>{
      const x=a.row[sort.name],y=b.row[sort.name]
      if(x==null||y==null)return x==null&&y==null?a.i-b.i:x==null?1:-1
      return (x===y?0:x>y?1:-1)*sort.dir||a.i-b.i
    })
  }
  const pinned=a?.pinned==null?-1:rows.findIndex(({row})=>row[a.key]===a.pinned)
  const target=pinned<0?-1:Math.floor(pinned/50)
  useLayoutEffect(()=>{
    if(target>=0)go(target)
  },[a?.pinned,pinned,sort])
  useLayoutEffect(()=>{
    const el=viewport.current
    if(!el)return
    measureTable(el)
    if(page===target)expose(el,el.querySelector('tr.pin'))
  },[a?.pinned,pinned,sort,page])
  function navigate(e){
    if(e.key==='Escape'){a.clear();return}
    const row=e.currentTarget,parent=row.parentElement
    const next={ArrowUp:row.previousElementSibling,ArrowDown:row.nextElementSibling,
      Home:parent.firstElementChild,End:parent.lastElementChild}[e.key]
    if(!next)return
    e.preventDefault()
    next.querySelector('button').focus({preventScroll:true})
    expose(viewport.current,next)
  }
  const numericCols=headers.filter(h=>h.numeric)
  const shared=title&&numericCols.length>1&&numericCols.every(h=>h.suffix===unit)&&unit
  function header({name,numeric,suffix}){
    const dir=sortable&&sort?.name===name?sort.dir:0
    const label=<span class="column-name">{name}{!shared&&suffix&&<span class="table-unit"> ({suffix})</span>}</span>
    return <th key={name} class={numeric?'num':''} scope="col"
      aria-sort={dir?(dir===1?'ascending':'descending'):undefined}>
      {sortable?<button type="button" title={dir===-1?'恢复原顺序':dir===1?'按降序排列':'按升序排列'}
        onClick={()=>{go(0);order(dir===-1?null:{name,dir:dir===1?-1:1})}}>
        {label}<svg viewBox="0 0 12 16" width="12" height="16" fill="none" stroke="currentColor"
          stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
          {dir?<path d="M6 2.5v11M2 6.5l4-4 4 4" transform={dir===-1?'rotate(180 6 8)':undefined}/>:
            <path d="m3 6 3-3 3 3m-6 4 3 3 3-3"/>}
        </svg>
      </button>:label}
    </th>
  }
  if(!rows.length)return <div class="empty">{title&&<b>{title}</b>}没有符合条件的记录。</div>
  return <div class="data-table">
    {(title||pages>1)&&<div class="table-heading">
    {title&&<strong>{title}</strong>}
    {shared&&<span class="table-unit">单位为{shared}</span>}
    {pages>1 && <nav class="pages" aria-label="表格翻页">
      <span aria-live="polite">{page*50+1}–{Math.min((page+1)*50,rows.length)} / {rows.length}</span>
      <button type="button" disabled={!page} onClick={()=>go(page-1)}>上一页</button>
      <button type="button" disabled={page+1===pages} onClick={()=>go(page+1)}>下一页</button>
    </nav>}
    </div>}
    <div ref={viewport} class="table-scroll" onScroll={e=>edges(e.currentTarget)} role="region" aria-label={title||'数据表'}>
    <table ref={table} aria-label={title||'数据表'}>
      <thead><tr>{headers.map(header)}</tr></thead>
      <tbody onPointerLeave={()=>{pointed.current=null}}>{rows.slice(page*50,page*50+50).map(({row,i})=>{
        const key=a?row[a.key]:i
        // A linked paragraph can wrap and move the next row under a still
        // pointer. Only real movement can start another preview.
        const events=a?{
          onPointerMove:e=>{
            if(e.pointerType==='touch'||a.pinned!=null||pointed.current===key)return
            pointed.current=key
            a.point(key)
          },
          onPointerLeave:()=>{if(pointed.current===key)a.leave()},
          onClick:()=>{pointed.current=null;a.toggle(key)},
          onFocus:e=>{if(e.target.matches(':focus-visible'))a.point(key)},onBlur:a.leave,
          onKeyDown:navigate
        }:{}
        return <tr key={typeof key+key} {...events}
          class={a?'inspect'+(a.current===key?' current':'')+(a.pinned===key?' pin':''):''}>
          {headers.map(({name,numeric,i})=><td key={name} class={numeric?'num':''}>
            {i===0&&a?<button type="button" aria-pressed={a.pinned===key}
              aria-label={String(row[name]??key)+' 查值'}>{display(row[name])}</button>:numeric?display(row[name]):<span class="cell-text">{display(row[name])}</span>}
          </td>)}
        </tr>
      })}</tbody>
    </table>
    </div>
  </div>
}

const localKey=Symbol('position')
const localX=Symbol('x')
function normalize({data,values,series,x,y,label}){
  if(data)return {data:ownRows(data),x,y}
  const fields=series??[{name:label||'数值',values}]
  const rows=fields[0].values.map((_,i)=>{
    const row=Object.create(null)
    row[localX]=i+1
    for(const {name,values} of fields)row[name]=values[i]
    return row
  })
  return {data:rows,x:localX,y:fields.map(f=>f.name)}
}

// Retain the chosen x when filtering or reordering a series. Repeated
// coordinates use positions unless the model supplies explicit record keys.
function useInspection(rows,external,x){
  const [hover,point]=useState(null),[pinned,pin]=useState(null)
  const source=useRef(null)
  if(!external){
    const unique=x!=null&&new Set(rows.map(r=>r[x])).size===rows.length&&rows.every(r=>r[x]!=null)
    rows.forEach((row,i)=>row[localKey]=unique?typeof row[x]+':'+row[x]:i)
  }
  useLayoutEffect(()=>{
    if(hover!=null&&!rows.some(r=>r[localKey]===hover))point(null)
    if(pinned!=null&&!rows.some(r=>r[localKey]===pinned))pin(null)
  },[rows,hover,pinned])
  if(!external){
    return {key:localKey,current:pinned??hover,pinned,hover,point,
      toggle:k=>{pin(prev=>prev===k?null:k);point(null)},
      leave:()=>point(null),clear:()=>{pin(null);point(null)}}
  }
  function seek(k){
    if(source.current===k)return
    source.current=k
    external.point(k)
  }
  return {...external,point:seek,leave:()=>seek(null),
    clear:()=>{source.current=null;external.clear()},
    toggle:k=>{source.current=external.pinned===k?null:k;external.toggle(k)}}
}

export function LineChart(props){
  return <Plot {...props} children={[{tag:'LineMark',fields:{}}]}/>
}
export function Plot(props){
  const {children:marks,title}=props
  const {data,x,y}=normalize(props)
  const inspect=useInspection(data,props.inspect,x)
  if(!data.length)return <figure class="empty"><b>{title}</b>没有符合条件的记录。</figure>
  if(marks.some(m=>m.tag==='IntervalMark'))return <IntervalMark plot={{...props,data,inspect}} marks={marks}/>
  const bands=marks.filter(m=>m.tag==='AreaMark'&&m.fields.lower!=null)
  if(!data.some(d=>y.some(k=>Number.isFinite(d[k]))||
    bands.some(({fields})=>Number.isFinite(d[fields.lower])&&Number.isFinite(d[fields.upper]))))
    return <figure class="empty"><b>{title}</b>所有记录均缺测。</figure>
  return <Chart {...props} x={x} y={y} data={data} inspect={inspect} marks={marks}/>
}
