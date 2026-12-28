import {useId,useLayoutEffect,useRef,useState} from 'preact/hooks'
import {Icon} from './icons.jsx'
import {usePanel} from './editing.jsx'

const two=n=>String(n).padStart(2,'0')
const padYear=n=>String(n).padStart(4,'0')
const clamp=(n,hi)=>Math.max(0,Math.min(n,hi))
const localDay=d=>padYear(d.getFullYear())+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())
const localTime=d=>two(d.getHours())+':'+two(d.getMinutes())
// Use UTC purely for calendar arithmetic. Values passed to the answer stay
// local YYYY-MM-DD and HH:mm strings, including across daylight saving changes.
const dayMs=86400000
const iso=ms=>new Date(ms).toISOString().split('T')[0]
const validDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!s.startsWith('0000')&&
  Number.isFinite(Date.parse(s))&&iso(Date.parse(s))===s
const validTime=s=>/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?$/.test(s)
const weekdays=['一','二','三','四','五','六','日']
const monthOf=s=>(Number(s.slice(0,4))-1)*12+Number(s.slice(5,7))-1
const lastMonth=9999*12-1
const monthStart=m=>Date.parse(padYear(Math.floor(m/12)+1)+'-'+two(m%12+1)+'-01')

function Calendar({value,pick}){
  const today=localDay(new Date()),initial=validDay(value)?value:today
  const [cursor,move]=useState(initial),[months,overview]=useState(false)
  const month=monthOf(cursor),year=1+Math.floor(month/12),first=monthStart(month)
  const start=first-(new Date(first).getUTCDay()+6)%7*dayMs
  const grid=useRef(),focus=useRef(false)
  useLayoutEffect(()=>{
    if(focus.current)grid.current.querySelector('[tabindex="0"]')?.focus({preventScroll:true})
    focus.current=false
  },[cursor,months])
  function shift(n){
    const m=clamp(month+n,lastMonth),base=monthStart(m)
    const last=m===lastMonth?31:(monthStart(m+1)-base)/dayMs
    move(iso(base+(Math.min(last,Number(cursor.slice(8)))-1)*dayMs))
  }
  function key(e){
    const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:months?-3:-7,ArrowDown:months?3:7}[e.key]
    if(!offset&&e.key!=='PageDown'&&e.key!=='PageUp')return
    e.preventDefault()
    focus.current=true
    if(!offset)shift((e.key==='PageUp'?-1:1)*(months||e.shiftKey?12:1))
    else if(months)shift(offset)
    else{
      const next=iso(Date.parse(cursor)+offset*dayMs)
      if(validDay(next))move(next)
    }
  }
  const unit=months?'年':'个月'
  return <>
    <div class="cal-head">
      <button type="button" aria-live="polite" aria-expanded={months} onClick={()=>overview(!months)}>
        {year} 年{months?'':' '+(month%12+1)+' 月'}<Icon name="chevron-down" size={16}/>
      </button>
      <button type="button" aria-label={'上一'+unit} disabled={months?year===1:!month}
        onClick={()=>shift(months?-12:-1)}><Icon name="chevron-down"/></button>
      <button type="button" aria-label={'下一'+unit} disabled={months?year===9999:month===lastMonth}
        onClick={()=>shift(months?12:1)}><Icon name="chevron-down"/></button>
    </div>
    <div ref={grid} class={'cal-grid'+(months?' months':'')} onKeyDown={key}>
      {months?Array.from({length:12},(_,i)=>
        <button type="button" tabIndex={i===month%12?0:-1} aria-pressed={i===month%12}
          onClick={()=>{focus.current=true;shift(i-month%12);overview(false)}}>{i+1} 月</button>
      ):<>
        {weekdays.map(w=><span aria-hidden="true">{w}</span>)}
        {Array.from({length:42},(_,i)=>{
          const day=iso(start+i*dayMs)
          if(day.length!==10||day.startsWith('0000'))return <span/>
          return <button type="button" aria-label={day} aria-pressed={day===value} tabIndex={day===cursor?0:-1}
            aria-current={day===today?'date':undefined} class={monthOf(day)===month?'':'outside'}
            onClick={()=>pick(day)}>{Number(day.slice(8))}</button>
        })}
      </>}
    </div>
    <div class="picker-foot">
      <button type="button" onClick={()=>pick('')}>清空</button>
      <button type="button" onClick={()=>pick(today)}>今天</button>
    </div>
  </>
}

const wheelReading=el=>clamp(Math.round(el.scrollTop/el.firstElementChild.offsetHeight),el.childElementCount-1)
function Wheel({label,count,value,select}){
  const column=useRef(),timer=useRef(),latest=useRef()
  latest.current=select
  const step=()=>column.current.firstElementChild.offsetHeight
  // Programmatic alignment must never dispatch an edit on opening a field.
  useLayoutEffect(()=>{
    const el=column.current
    const align=()=>{if(step())el.scrollTop=step()*value}
    align()
    const observer=new ResizeObserver(align)
    observer.observe(el)
    return ()=>{observer.disconnect();clearTimeout(timer.current)}
  },[value])
  function settle(){
    clearTimeout(timer.current)
    timer.current=setTimeout(()=>{
      const el=column.current
      if(!el||!step())return
      const n=wheelReading(el)
      if(n!==value)latest.current(n)
    },95)
  }
  function key(e){
    const next={ArrowDown:value+1,ArrowUp:value-1,PageDown:value+5,PageUp:value-5,Home:0,End:count-1}[e.key]
    if(next===undefined)return
    e.preventDefault()
    select(clamp(next,count-1))
  }
  return <div class="wheel" role="spinbutton" tabIndex={0} ref={column} aria-label={label}
    aria-valuenow={value} aria-valuemin={0} aria-valuemax={count-1} aria-valuetext={two(value)}
    onScroll={settle} onKeyDown={key}>
    {Array.from({length:count},(_,i)=><span aria-hidden="true" data-value={i} class={i===value?'current':''} onClick={()=>{
      clearTimeout(timer.current)
      column.current.scrollTop=i*step()
      select(i)
    }}>{two(i)}</span>)}
  </div>
}

function Clock({value,change,pick}){
  const pair=useRef()
  const time=validTime(value)?value:'00:00'
  const [hour,minute]=time.split(':').map(Number)
  // A click on Done can precede the last scroll event on either column.
  function done(){
    const wheels=pair.current.querySelectorAll('.wheel')
    pick(two(wheelReading(wheels[0]))+':'+two(wheelReading(wheels[1]))+time.slice(5))
  }
  return <>
    <div class="clock-head" aria-hidden="true"><span>小时</span><span>分钟</span></div>
    <div class="wheels" ref={pair}>
      <Wheel label="小时" count={24} value={hour} select={h=>change(two(h)+time.slice(2))}/>
      <span aria-hidden="true">:</span>
      <Wheel label="分钟" count={60} value={minute} select={m=>change(time.slice(0,3)+two(m)+time.slice(5))}/>
    </div>
    <div class="picker-foot">
      <button type="button" onClick={()=>pick('')}>清空</button>
      <button type="button" onClick={()=>change(localTime(new Date()))}>现在</button>
      <button type="button" onClick={done}>完成</button>
    </div>
  </>
}

const glyph={
  date:'M6 4h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Zm1-2v4m10-4v4M3 10h18m-13 5h2',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2'
}

export function TemporalField({label,type,value,onChange,error,readOnly,disabled,onCommit}){
  const id=useId(),input=useRef(),toggle=useRef(),focus=useRef(false)
  const [open,show]=useState(false),[draft,edit]=useState(null),[invalid,warn]=useState(false)
  const date=type==='date',valid=date?validDay:validTime
  const locked=disabled||readOnly,visible=open&&!locked
  const close=()=>show(false)
  const popup=usePanel(visible,close,true)
  const problem=invalid?(date?'请输入有效日期，如 2026-12-28':'请输入有效时间，如 09:30'):error
  const reset=()=>{edit(null);warn(false)}
  useLayoutEffect(()=>{if(locked){reset();close()}},[locked])
  useLayoutEffect(()=>{
    if(visible&&focus.current)popup.current.querySelector('[tabindex="0"]')?.focus({preventScroll:true})
    focus.current=false
  },[visible])
  function change(s){
    reset()
    if(!locked&&s!==value)onChange(s)
  }
  function pick(s){
    change(s)
    close()
    toggle.current.focus({preventScroll:true})
  }
  function typeValue(s){
    close()
    const text=s.trim()
    const formatted=date?text.replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3'):
      text.replace(/^(\d\d)(\d\d)$/,'$1:$2')
    if(!formatted||valid(formatted))change(formatted)
    else{edit(s);warn(false)}
  }
  function key(e){
    if(locked||e.isComposing)return
    if(e.key==='Escape'&&(visible||draft!=null)){
      e.preventDefault();e.stopPropagation()
      reset();close();input.current.focus({preventScroll:true})
    }else if(e.target===input.current&&e.key==='ArrowDown'){
      e.preventDefault()
      if(visible)popup.current.querySelector('[tabindex="0"]')?.focus({preventScroll:true})
      else{focus.current=true;show(true)}
    }else if(e.key==='Enter'&&(e.target===input.current||e.target.role==='spinbutton')){
      e.preventDefault()
      if(draft!=null){warn(true);return}
      close();input.current.focus({preventScroll:true})
      if(!value||valid(value))onCommit?.(value)
    }
  }
  return <div class="field temporal" onKeyDown={key} onFocusOut={e=>{
    if(!e.currentTarget.contains(e.relatedTarget)){close();warn(draft!=null)}
  }}>
    <label htmlFor={id}>{label}</label>
    <div class="ed-anchor">
      <div class="temporal-input">
        <input id={id} ref={input} type="text" inputMode="numeric" autoComplete="off"
          placeholder={date?'年-月-日':'时:分'} value={draft??value} readOnly={readOnly} disabled={disabled}
          aria-invalid={!!problem} aria-describedby={problem?id+'err':undefined}
          aria-haspopup="dialog" aria-expanded={visible} aria-controls={id+'picker'}
          onClick={()=>{if(!locked)show(true)}} onInput={e=>typeValue(e.currentTarget.value)}/>
        <button type="button" ref={toggle} aria-label={'选择'+label} disabled={locked}
          aria-haspopup="dialog" aria-controls={id+'picker'} aria-expanded={visible}
          onClick={e=>{
            toggle.current.focus({preventScroll:true})
            focus.current=!e.detail
            show(!visible)
          }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyph[type]}/></svg>
        </button>
      </div>
      <div class={'ed-panel picker '+type} id={id+'picker'} hidden={!visible} ref={popup} role="dialog"
        aria-label={label} onMouseDown={e=>e.preventDefault()}>
        {visible&&(date?<Calendar value={value} pick={pick}/>:<Clock value={value} change={change} pick={pick}/>)}
      </div>
    </div>
    {problem&&<span class="error" role="alert" id={id+'err'}>{problem}</span>}
  </div>
}
