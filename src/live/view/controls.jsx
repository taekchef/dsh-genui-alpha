import {toChildArray} from 'preact'
import {useId,useRef,useState,useLayoutEffect} from 'preact/hooks'
import {Icon} from './icons.jsx'
import {TemporalField} from './temporal.jsx'
import {MenuSelect, TextField} from './editing.jsx'
import {inspectItem} from './inspect.js'
import {useMeasure} from './measure.js'
export {RangeSlider} from './inputs.jsx'

export function Press({variant='default',selected,onPress,disabled,label,children,inspect:a}){
  const items=toChildArray(children)
  const iconOnly=items.length===1&&items[0].type===Icon
  const pressed=selected??(a?.pin?a.pinned===a.item:undefined)
  const option=variant==='option'&&pressed!=null&&!iconOnly
  // An inspect binding can itself supply the click. A bare, unfinished
  // action has no operation to offer yet and must not consume a tab stop.
  const inactive=disabled||(!onPress&&!a)
  return <button class={'press '+variant+(iconOnly?' icon-only':'')} type="button" disabled={inactive}
    aria-pressed={pressed} aria-label={label}
    {...(!inactive&&inspectItem(a))} {...(onPress && {onClick:()=>onPress()})}>
    {items.length?children:label}
    {option&&<span class="press-mark" aria-hidden="true"><Icon name="check"/></span>}
  </button>
}

export const Switch=({label,value,onChange,disabled,liveId})=>
  <button class="switch" type="button" role="switch" data-live-id={liveId} aria-checked={value}
    disabled={disabled} onClick={()=>onChange(!value)}><span>{label}</span><i aria-hidden="true"/></button>

export const Checkbox=({label,value,onChange,disabled,presentation})=>
  <label class={presentation==='task'?'check task':'check'}>
    <input type="checkbox" checked={value} disabled={disabled}
      onChange={e=>onChange(e.currentTarget.checked)}/>
    {presentation==='task'&&<Icon name="check"/>}
    <span>{label}</span>
  </label>

export function Slider({min=0,max=100,step=1,label,value,unit='',disabled,onChange,onCommit,liveId}){
  const gesture=useRef(null)
  const begin=e=>gesture.current??={start:value,pointer:e.pointerId,key:e.key}
  const done=e=>{
    const g=gesture.current
    if(!g||e.type==='keyup'&&g.key!==e.key||e.type==='pointerup'&&g.pointer!==e.pointerId)return
    gesture.current=null
    if(g.changed&&!g.cancelled&&!disabled)onCommit?.(e.currentTarget.valueAsNumber)
  }
  function cancel(e){
    const g=gesture.current
    if(!g)return
    // Escape doesn't stop a native drag or an auto-repeating arrow.
    // Discard the rest of that gesture until its original release.
    if(e.type==='pointercancel')gesture.current=null
    if(g.cancelled)return
    g.cancelled=true
    e.currentTarget.value=g.start
    if(g.changed&&!disabled)onChange(g.start)
  }
  const reading=unit?value+' '+unit:String(value)
  return <label class="slider" data-live-id={liveId}>
    <span>{label}</span><b aria-hidden="true">{reading}</b>
    <input aria-label={label} aria-valuetext={reading} type="range" value={value}
      min={min} max={max} step={step} disabled={disabled}
      onPointerDown={e=>{if(e.button===0&&e.isPrimary)begin(e)}} onPointerUp={done} onPointerCancel={cancel}
      onKeyDown={e=>{
        if(e.key==='Escape')cancel(e)
        else if(/^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)){
          if(begin(e).cancelled)e.preventDefault()
        }
      }}
      onKeyUp={done} onBlur={done}
      onInput={e=>{
        const g=begin(e)
        if(g.cancelled){e.currentTarget.value=g.start;return}
        g.changed=true
        onChange(e.currentTarget.valueAsNumber)
      }} style={{'--position':(value-min)/(max-min)}}/>
  </label>
}

// Measure how much room the labels actually need, independent of the visible
// layout. A font or container resize can change the shape without replacing
// the focused radio, switching its group or dispatching a choice.
function SegmentProbe({options,resize}){
  const room=useRef(),track=useRef()
  function measure(){
    const available=room.current.getBoundingClientRect().width
    if(!available)return
    const needed=track.current.getBoundingClientRect().width
    resize(needed>available?'list':available-needed<needed/options.length?'segments fill':'segments')
  }
  useMeasure(room,measure,[options.length])
  useMeasure(track,measure,[options.length])
  return <div class="radio-probe" aria-hidden="true" ref={room}>
    <div class="radio-measure" ref={track}>{options.map(o=>
      <i key={typeof o.value+o.value} data-label={o.label}/>
    )}</div>
  </div>
}

// Move one plate under the labels. A new selection retargets the browser's
// running transition. A change in layout just realigns the plate.
function SegmentChip({index,value}){
  const chip=useRef(),previous=useRef()
  useLayoutEffect(()=>{
    const el=chip.current,line=el.parentElement
    const item=line.children[index]
    function place(slide){
      const box=item.getBoundingClientRect()
      if(!box.width)return
      const x=box.left-line.getBoundingClientRect().left
      if(!slide&&previous.current?.x===x&&previous.current.width===box.width)return
      el.toggleAttribute('data-slide',slide)
      el.style.transform='translateX('+x+'px)'
      el.style.width=box.width+'px'
      previous.current={x,width:box.width,item}
    }
    place(!!previous.current&&previous.current.item!==item)
    const observer=new ResizeObserver(()=>place(false))
    observer.observe(line)
    observer.observe(item)
    return ()=>observer.disconnect()
  },[index,value])
  return <i class="segment-chip" ref={chip} aria-hidden="true"/>
}

function ChoiceGroup({label,options,value,onChange,disabled,presentation,multiple}){
  const id=useId(),[shape,resize]=useState('segments')
  const adaptive=presentation==='segments'&&!options.some(o=>o.detail)
  const segmented=adaptive&&shape!=='list'
  const index=segmented?options.findIndex(o=>!o.disabled&&o.value===value):-1
  const keys=multiple?new Set(value):null
  function choose(key){
    if(!multiple)return onChange(key)
    onChange(keys.has(key)?value.filter(k=>k!==key):value.concat(key))
  }
  return <fieldset class={'radios '+(adaptive?shape:'list')} disabled={disabled}>
    <legend>{label}</legend>
    <div class="radio-line">{options.map((o,i)=>
      <label key={typeof o.value+o.value} class={multiple?'check':undefined}>
        <input type={multiple?'checkbox':'radio'} name={id} aria-label={o.label}
          aria-describedby={o.detail?id+'-d'+i:undefined} disabled={o.disabled}
          checked={!o.disabled&&(multiple?keys.has(o.value):value===o.value)} onChange={()=>choose(o.value)}/>
        <span>{o.label}{o.detail&&<small id={id+'-d'+i}>{o.detail}</small>}</span>
      </label>
    )}{index>=0&&<SegmentChip index={index} value={value}/>}</div>
    {adaptive&&<SegmentProbe options={options} resize={resize}/>}
  </fieldset>
}

export function Select(props){
  const {multiple,presentation,searchable,value,options,label}=props
  const Control=!searchable&&(presentation==='segments'||presentation==='list'||
      multiple&&presentation!=='menu')?ChoiceGroup:MenuSelect
  if(!multiple&&value!=null&&!options.some(o=>o.value===value)){
    // Keep the external value visible without making it an extra option.
    // Bound the accessible label too, preserving whole Unicode code points.
    const limit=24, text=String(value)
    const chars=Array.from(text.slice(0,2*limit+1))
    const current=chars.length>limit?chars.slice(0,limit).join('')+'…':text
    return <Control {...props} label={label+'（当前 '+current+'）'} value={null}/>
  }
  return <Control {...props}/>
}

export function Disclosure({label,open,onChange,children}){
  const id=useId(),button=useRef(),panel=useRef()
  useLayoutEffect(()=>{
    if(!open&&panel.current.contains(document.activeElement))button.current.focus({preventScroll:true})
  },[open])
  return <div class="details">
    <button ref={button} type="button" aria-expanded={open} aria-controls={id}
      onClick={()=>onChange(!open)}><Icon name="chevron-down"/>{label}</button>
    <div ref={panel} class="flow" id={id} hidden={!open}>{children}</div>
  </div>
}

export function Field(props){
  if(props.type==='date'||props.type==='time')return <TemporalField key={props.type} {...props}/>
  return <TextField {...props}/>
}

export function NumberField({label,value,min,max,step=1,unit,onChange,readOnly,disabled}){
  const id=useId(),[draft,edit]=useState(null),[err,warn]=useState(''),composing=useRef(false)
  const restore=()=>{edit(null);warn('')}
  const n=draft===null?value:Number(draft),rel=(n-(min??0))/step
  const valid=draft===null||/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(draft.trim())&&
    Number.isFinite(n)&&!(n<min||n>max)&&Math.abs(rel-Math.round(rel))<1e-7
  function advance(n,d){
    const next=Number((n+d*step).toPrecision(14))
    return next<min||next>max||!Number.isFinite(next)?n:next
  }
  function commit(d=0){
    if(disabled||readOnly||composing.current)return
    if(!valid){
      const range=[min==null?'':'不小于 '+min,max==null?'':'不大于 '+max].filter(Boolean).join('、')
      warn('请输入'+range+'的数，步长 '+step+'。')
      return
    }
    const next=d?advance(n,d):n
    if(value!==next)onChange(next)
    restore()
  }
  function button(name,d){
    return <button aria-label={(d===1?'增加':'减少')+label} type="button"
      onMouseDown={e=>{if(draft!==null)e.preventDefault()}} onClick={()=>commit(d)}
      disabled={disabled||readOnly||!!err||valid&&advance(n,d)===n}>
      <Icon name={name}/>
    </button>
  }
  return <div class="number">
    <label id={id+'label'} htmlFor={id}>{label}</label>
    <div class="stepper">
      {button('minus',-1)}
      <label class="stepper-value">
        <input id={id} type="text" inputMode="decimal" disabled={disabled} readOnly={readOnly}
          role="spinbutton" aria-valuemin={min} aria-valuemax={max} aria-valuenow={valid?n:value}
          aria-labelledby={id+'label'} aria-invalid={!!err}
          aria-describedby={[unit&&id+'unit',err&&id+'err'].filter(Boolean).join(' ')||undefined}
          value={draft??String(value)}
          oncompositionstart={()=>{composing.current=true}}
          oncompositionend={()=>{composing.current=false}}
          onInput={e=>{edit(e.currentTarget.value);warn('')}}
          onBlur={()=>{if(draft!==null)commit()}}
          onKeyDown={e=>{
            if(e.isComposing||composing.current||readOnly||e.keyCode===229)return
            if(e.key==='Escape')restore()
            if(e.key==='Enter')commit()
            if((e.key==='ArrowUp'||e.key==='ArrowDown')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
              e.preventDefault()
              commit(e.key==='ArrowUp'?1:-1)
            }
          }}/>
        {unit&&<span id={id+'unit'}>{unit}</span>}
      </label>
      {button('plus',1)}
    </div>
    {err&&<span class="error" role="alert" id={id+'err'}>{err}当前仍按 {value} {unit} 计算。</span>}
  </div>
}
