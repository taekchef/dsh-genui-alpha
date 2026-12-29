import {useLayoutEffect,useRef,useState} from 'preact/hooks'

// Native numeric validation and the runtime check use the same min and step.
// Draft text stays in the renderer. A linked value change replaces the editor.
export function Reading({label,reading,value,min,max,step,unit,disabled,save}){
  const [editing,open]=useState(false)
  const field=useRef(),returnFocus=useRef(false)
  useLayoutEffect(()=>{
    if(editing||returnFocus.current)field.current.focus({preventScroll:true})
    returnFocus.current=false
  },[editing])
  if(disabled)return <b>{reading}</b>
  if(!editing)return <button type="button" class="reading" ref={field}
    aria-label={'精调'+label+'，'+reading} title="输入精确数值" onClick={()=>open(true)}>{reading}</button>
  return <b class="exact">
    <input type="number" ref={field} aria-label={'精调'+label} required inputMode="decimal"
      min={min} max={max} step={step} defaultValue={value} onFocus={e=>e.currentTarget.select()}
      onKeyDown={e=>{
        if(e.isComposing||!['Enter','Escape'].includes(e.key))return
        e.preventDefault()
        const el=e.currentTarget
        if(e.key==='Escape')el.value=String(value)
        else if(!el.reportValidity())return
        returnFocus.current=true
        el.blur()
      }}
      onChange={e=>{
        const el=e.currentTarget
        if(!disabled&&el.validity.valid&&el.valueAsNumber!==value)save(el.valueAsNumber)
      }}
      onBlur={()=>open(false)}/>
    {unit}
  </b>
}

// Keep both coordinates in one local draft until the user confirms. No
// intermediate X-only edit and no extra model-facing event or state.
export function Position({track,label,value,save,cancel}){
  const fields=useRef([])
  const pair=Array.isArray(value)
  function apply(){
    const inputs=fields.current
    if(inputs.every(input=>input.reportValidity())){
      const next=inputs.map(input=>input.valueAsNumber)
      save(pair?next:next[0])
    }
  }
  return <span class="position exact" onKeyDown={e=>{
    if(e.isComposing)return
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel()}
    if(e.key==='Enter'){e.preventDefault();apply()}
  }}>
    {(pair?value:[value]).map((n,i)=>{
      const axis=pair?'XY'[i]:''
      return <label key={i}>{axis}<input ref={el=>{fields.current[i]=el}} type="number"
        aria-label={label+' '+axis} min={pair?track.min[i]:track.min}
        max={pair?track.max[i]:track.max} step={track.step} defaultValue={n}
        required inputMode="decimal" onFocus={e=>e.currentTarget.select()}/></label>
    })}
    <button type="button" onClick={apply}>确定</button>
  </span>
}
