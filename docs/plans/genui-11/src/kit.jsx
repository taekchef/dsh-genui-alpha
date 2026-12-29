// Renderer for the vetted research examples, not a general author execution environment.
import {h,Fragment,toChildArray} from 'preact'
import {useId,useRef,useLayoutEffect,useState} from 'preact/hooks'
export {Table, LineChart, Plot, LineMark, DotMark, RuleY, BarMark, useInspect} from './data.jsx'
export {IntervalMark} from './interval.jsx'
export {AreaMark} from './layers.jsx'
export {Viewport} from './viewport.jsx'
export {RangeSlider} from './inputs.jsx'
import {TemporalField} from './inputs.jsx'
import {SearchSelect, MultiField} from './editing.jsx'
export const Paragraph=({children})=><p class={toChildArray(children).length===1&&toChildArray(children)[0]?.props?.size==='caption'?'caption':''}>{children}</p>
export const Bold=({children})=><strong>{children}</strong>
export const Heading=({level=2,children})=>h('h'+level,null,children)
export const Live=({children})=><div class="live flow">{children}</div>
export const Text=({size='body',weight='regular',tone='body',children})=><span class={'txt size-'+size+' wt-'+weight+' ink-'+tone}>{children}</span>
export const Value=({size='body',digits,tone='body',unit,children:n})=><span class={'value size-'+size+' ink-'+tone}>{n==null?<span role="img" aria-label="缺测">—</span>:<><b>{(digits==null?String(n):n.toFixed(digits)).replace(/^-/,'−')}</b>{unit&&<small>{unit}</small>}</>}</span>
const space=(x='md')=>typeof x==='number'?x+'px':'var(--'+x+')'
export const Row=({gap,align='center',justify='start',children})=><div class="row" style={{gap:space(gap),alignItems:align,justifyContent:justify==='between'?'space-between':justify}}>{children}</div>
export const Stack=({gap,children})=><div class="stack" style={{gap:space(gap)}}>{children}</div>
export const Grid=({min=192,gap,children})=><div class="grid" style={{gap:space(gap),gridTemplateColumns:'repeat(auto-fit,minmax(min('+min+'px,100%),1fr))'}}>{children}</div>
export const Theme=({accent,children})=><div class={'theme tone-'+accent}>{children}</div>
export function Split({ratio=[1,1],min=240,gap,children}){
 const ref=useRef(),[wide,toggle]=useState(false)
 useLayoutEffect(()=>{
   const observe=new ResizeObserver(([e])=>toggle(e.contentRect.width>=min*2+parseFloat(getComputedStyle(e.target).columnGap)))
   observe.observe(ref.current);return()=>observe.disconnect()
 },[min,gap])
 return <div ref={ref} class="grid split" style={{gap:space(gap),gridTemplateColumns:wide?ratio.map(r=>'minmax('+min+'px,'+r+'fr)').join(' '):'minmax(0,1fr)'}}>{children}</div>
}
export const Box=({gap,pad=0,children})=><div class={gap==null?'flow':'stack'} style={{padding:space(pad),gap:space(gap)}}>{children}</div>
export const Surface=({tone='surface',pad='lg',gap,children})=><section class={'surface '+tone+' '+(gap==null?'flow':'stack')} style={{padding:space(pad),gap:space(gap)}}>{children}</section>
export const Meter=({min=0,max,value,label})=><div class="meter" role="meter" aria-valuemin={min} aria-valuenow={value} aria-valuemax={max} aria-label={label}><i style={{width:100*(value-min)/(max-min)+'%'}}/></div>
const icons={
  check:"m5 12 5 5L20 6",close:"M6 6l12 12M6 18 18 6",info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5",
  warning:"M12 3 2 20h20L12 3Zm0 6v4m0 3v.5",plus:"M4 12h16M12 4v16",minus:"M4 12h16",
  "arrow-left":"M20 12H4m7-7-7 7 7 7","arrow-right":"M4 12h16m-7-7 7 7-7 7",
  reset:"M4 4v6h6M4 10a8 8 0 1 1 1.3 7",play:"M6 4v16l14-8Z",pause:"M7 4v16M17 4v16","chevron-down":"m6 9 6 6 6-6"
}
export const Icon=({name,size='1em',label})=><svg width={size} height={size} viewBox="0 0 24 24" role={label?'img':undefined} aria-hidden={!label} aria-label={label} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={icons[name]}/></svg>
export const asset={inline:(m,x)=>'data:'+m+';base64,'+x}
export const Image=({asset:src,alt})=><img class="raster" src={src} alt={alt}/>
export const Press=({variant='default',selected,onPress,disabled,label,children})=><button class={'press '+variant} onClick={onPress} disabled={disabled} aria-pressed={selected} aria-label={label}>{children}</button>
export const Switch=({label,value,onChange,disabled})=><button class="switch" type="button" role="switch" aria-checked={value} disabled={disabled} onClick={()=>onChange(!value)}>{label}<i/></button>
export const Checkbox=({label,value,onChange,disabled})=><label class="check"><input type="checkbox" checked={value} onChange={e=>onChange(e.currentTarget.checked)} disabled={disabled}/>{label}</label>
export const Slider=({min,max,step=1,label,value,unit,disabled,onChange})=><label class="slider">
 <span>{label}</span><output>{value} {unit}</output>
 <input aria-label={label} aria-valuetext={value+' '+unit} type="range" value={value} min={min} max={max} step={step} disabled={disabled} onInput={e=>onChange(e.currentTarget.valueAsNumber)} style={{'--progress':(value-min)*100/(max-min)+'%'}}/>
</label>
function RadioGroup({label,options,value,onChange,disabled}){
 const id=useId()
 return <fieldset class="radios" disabled={disabled}><legend>{label}</legend><div>{options.map(o=>
  <label key={o.value}><input name={id} aria-label={o.label} checked={value===o.value} type="radio" disabled={o.disabled} onChange={()=>onChange(o.value)}/><span>{o.label}</span></label>
 )}</div></fieldset>
}
export function Select(props){
 if(props.searchable||props.multiple)return <SearchSelect {...props}/>
 if(props.presentation==='segments')return <RadioGroup {...props}/>
 const {label,options,value,onChange,disabled}=props
 const idx=options.findIndex(o=>o.value===value&&!o.disabled)
 return <label class="select">{label}<select disabled={disabled} value={String(idx)} onChange={e=>{const o=options[Number(e.currentTarget.value)];if(o&&!o.disabled)onChange(o.value)}}>{idx===-1&&<option value="-1" disabled>请选择</option>}{options.map((o,i)=><option key={o.value} value={i} disabled={o.disabled}>{o.label}</option>)}</select></label>
}
export function Disclosure({label,open,onChange,children}){
 const id=useId()
 return <div class="details"><button aria-expanded={open} aria-controls={id} onClick={()=>onChange(!open)}><Icon name="chevron-down"/>{label}</button><div id={id} hidden={!open}>{children}</div></div>
}
export function Field(props){
 if(props.type==='date'||props.type==='time')return <TemporalField {...props}/>
 if(props.rows>1)return <MultiField {...props}/>
 return <SingleField {...props}/>
}
function SingleField({label,value,onChange,error,readOnly,disabled,onCommit}){
 const id=useId()
 return <div class="field">
  <label htmlFor={id}>{label}</label>
  <input type="text" id={id} value={value} readOnly={readOnly} disabled={disabled} aria-invalid={!!error} aria-describedby={error?id+'err':undefined} onInput={e=>onChange(e.currentTarget.value)}
  onKeyDown={e=>{if(!e.isComposing&&e.key==='Enter'&&!readOnly)onCommit?.(e.currentTarget.value)}}/>
  {error&&<span class="error" id={id+'err'} role="alert">{error}</span>}
 </div>
}
export function NumberField({label,value,min,max,step=1,unit,onChange,readOnly,disabled}){
 const id=useId(),[draft,edit]=useState(null),[err,warn]=useState(''),current=String(value)
 const restore=()=>{edit(null);warn('')}
 function commit(raw){
  if(disabled||readOnly)return
  const n=Number(raw), rel=(n-min)/step
  if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw.trim())||!Number.isFinite(n)||n<min||n>max||Math.abs(rel-Math.round(rel))>1e-8){
   warn('请输入 '+min+' 到 '+max+' 之间的数，步长 '+step+'。')
   return
  }
  if(value!==n)onChange(n)
  restore()
 }
 const adjust=n=>{if(!disabled&&!readOnly&&n>=min&&n<=max){onChange(n);restore()}}
 const btn=(name,d)=><button aria-label={(d===1?'增加':'减少')+label} type="button" onClick={()=>adjust(value+step*d)}
 disabled={disabled||readOnly||!!err||value+step*d<min||value+step*d>max}><Icon name={name}/></button>
 return <div class="number">
  <label htmlFor={id}>{label}</label>
  <div class="stepper">
   {btn('minus',-1)}
   <input id={id} type="text" inputMode="decimal" disabled={disabled} readOnly={readOnly} aria-describedby={id+'unit'+(err?' '+id+'err':'')} aria-invalid={!!err} value={draft??current}
    onInput={e=>{edit(e.currentTarget.value);warn('')}} onBlur={e=>{if(draft!=null)commit(e.currentTarget.value)}} onKeyDown={e=>{
      if(e.isComposing||readOnly||e.keyCode===229)return
      if(e.key==='Escape')restore()
      if(e.key==='Enter')commit(e.currentTarget.value)
    }}/>
   <span id={id+'unit'}>{unit}</span>
   {btn('plus',1)}
  </div>
  {err&&<span class="error" role="alert" id={id+'err'}>{err}当前仍按 {value} {unit} 计算。</span>}
 </div>
}
const paint=x=>!x?'currentColor':x==='none'||x.startsWith('#')?x:'var(--'+x+')'
export const Scene=({box,alt,children})=><div class="scene"><svg viewBox={box.join(' ')} role="img" aria-label={alt}>{children}</svg></div>
export const Line=({a,b,stroke,width})=><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={paint(stroke)} stroke-width={width}/>
export const Polyline=({points,stroke,width})=><polyline points={points.map(p=>p.join(',')).join(' ')} stroke={paint(stroke)} stroke-width={width} fill="none"/>
export const Path=({d,stroke,width,fill='none'})=><path d={d} stroke={stroke?paint(stroke):fill==='none'?'currentColor':'none'} stroke-width={width} fill={paint(fill)}/>
export const Group=({transform,children})=><g transform={transform?'matrix('+transform.join(' ')+')':undefined}>{children}</g>
export const Circle=({at,r,fill='none',stroke,width})=><circle cx={at[0]} cy={at[1]} r={r} fill={paint(fill)} stroke={paint(stroke)} stroke-width={width}/>
export const Dot=({at,r,fill})=><circle cx={at[0]} cy={at[1]} r={r} fill={paint(fill)} stroke="none"/>
export const Label=({at,anchor='middle',fill,children})=><text x={at[0]} y={at[1]} text-anchor={anchor} fill={paint(fill)} stroke="none">{children}</text>
export const Rect=({at,size,fill,stroke,width})=><rect x={at[0]} y={at[1]} width={size[0]} height={size[1]} fill={paint(fill||"none")} stroke={stroke?paint(stroke):"none"} stroke-width={width}/>
