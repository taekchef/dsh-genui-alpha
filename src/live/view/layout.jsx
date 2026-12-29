import {accentFor,rgb,luminance} from './contrast.js'
import {useMeasure} from './measure.js'
import {h,toChildArray} from 'preact'
import {useRef,useState} from 'preact/hooks'

const spaces=['xs','sm','md','lg']
const space=(v='md',type='')=>typeof v==='number'?v+'px':
  spaces.includes(v)?'var(--'+type+v+')':'0px'
const sizes=['caption','body','title','display']
const textSize=size=>sizes.includes(size)?'size-'+size:''
const typeStyle=size=>typeof size==='number'?{fontSize:size+'px'}:{}
const tones=['muted','body','accent','danger']
const ink=tone=>tones.includes(tone)?'ink-'+tone:''
const readingStyles={metric:'metric-label',detail:'size-caption',peer:'text-reading'}

export function Paragraph({children}){
  const nodes=toChildArray(children)
  const only=nodes.length===1&&nodes[0]
  // CSS :only-child ignores the plain text on either side of an inline span.
  const role=only?.props?.size==='caption'?'caption':only?.type===Value?'readout':''
  return <p class={only?.type===Text?'single-text '+role:role}>{children}</p>
}
export function Heading({sublevel,level=sublevel??2,children}){
  const tag=[1,2,3,4,5,6].includes(level)?'h'+level:'h2'
  return h(tag,sublevel?{class:'subheading'}:null,children)
}
export function Text({children,size,weight='regular',tone,family='sans',align,labelRole}){
  const metric=labelRole==='metric'||labelRole==='detail'
  const role=labelRole==='action'?'action-label':size==null?readingStyles[labelRole]??'':''
  return <span class={['txt',role,textSize(size),metric&&tone==null?'metric-ink':ink(tone),'wt-'+weight,'font-'+family].join(' ')}
    style={{...typeStyle(size),textAlign:align}}>{children}</span>
}
export function Value({children:value,digits,tone,size,unit,label}){
  const number=<span class={['value',size==null?'auto':textSize(size),ink(tone)].join(' ')} style={typeStyle(size)}>
    {value==null?<span role="img" aria-label="缺测">—</span>:
     <><b>{typeof value==='string'?value:(digits==null?String(value):value.toFixed(digits)).replace(/^-/,'−')}</b>
       {unit&&<small class={/^(?:[%％‰‱°℃℉]|°[CF])$/.test(unit)?'symbol':undefined}>{unit}</small>}</>}
  </span>
  return label?<Stack inline metric><Text labelRole="metric">{label}</Text>{number}</Stack>:number
}
export const Meter=({min=0,max=100,value,label})=>
  <span class="meter" role={label?'meter':undefined} aria-hidden={!label} aria-valuemin={min}
    aria-valuenow={value} aria-valuemax={max} aria-label={label}>
    <i style={{width:100*(value-min)/(max-min)+'%'}}/>
  </span>

export function RowItem({layout:{grow,shrink,alignSelf}, children,inline}){
  const Tag=inline?'span':'div'
  return <Tag class="row-item" style={{flexGrow:grow,flexShrink:shrink,alignSelf}}>{children}</Tag>
}
export function Row({gap,align='center',justify='start',wrap=true,distribute,children,animate,iconLabel,metrics,inline}){
  const Tag=inline?'span':'div'
  return <Tag class={distribute==='equal'?'row equal':iconLabel?'row icon-label':metrics?'row metrics fit':'row'} data-animate={animate||undefined} style={{
    gap:space(gap),alignItems:align,flexWrap:wrap?'wrap':'nowrap',
    justifyContent:justify==='between'?'space-between':justify
  }}>{children}</Tag>
}
export function Stack({gap,animate,children,metric,inline}){
  const Tag=inline?'span':'div'
  return <Tag class={metric?'stack metric':'stack'} data-animate={animate||undefined} style={{gap:space(gap??(metric?'xs':'md'))}}>{children}</Tag>
}
export function Grid({min,content,gap,columns,children,animate}){
  const gutter=space(gap)
  const metrics=content==='readings'||content==='panels'
  // Base the track on the surrounding text. The Value itself may be set
  // much larger, which should affect only its actual content width.
  const floor=min!=null?min+'px':content==='panels'?'calc(8 * var(--text))':
    metrics||columns && content==='labels'?'calc(6 * var(--text))':'192px'
  // Only ordinary grids with an explicit column count reserve empty tracks.
  // Narrow screens can still reduce the count, down to one column.
  const track=columns?'max('+floor+', (100% - '+gutter+' * '+(columns-1)+') / '+columns+')':floor
  // Without an authored minimum let the number and unit contribute their
  // actual min-content width, even when a local theme changes the font.
  if(metrics && min==null)return <div class="grid metrics fit" data-animate={animate||undefined}
    style={{gap:gutter,'--track-floor':track}}>{children}</div>
  const reserve=Number.isSafeInteger(columns) && columns>0 && !metrics && (min!=null || content!=='labels')
  return <div class={metrics?'grid metrics':reserve?'grid reserved':'grid'} data-animate={animate||undefined} style={{
    gap:gutter,gridTemplateColumns:'repeat('+(reserve?'auto-fill':'auto-fit')+',minmax(min(100%,'+track+'),1fr))'
  }}>{children}</div>
}
export function Split({ratio=[1,1],min=240,gap,children,animate}){
  const ref=useRef(),[wide,toggle]=useState(false)
  useMeasure(ref,el=>toggle(el.clientWidth>=min*2+parseFloat(getComputedStyle(el).columnGap)),[min,gap])
  return <div ref={ref} class="grid split" data-animate={animate||undefined} style={{
    gap:space(gap),gridTemplateColumns:wide?
      ratio.map(r=>'minmax('+min+'px,'+r+'fr)').join(' '):'minmax(0,1fr)'
  }}>{children}</div>
}
const isHex=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)
export function Box({gap,pad=0,radius=0,fill,children,transfer,animate}){
  const style={padding:space(pad),gap:space(gap),borderRadius:space(radius,'r-')}
  if(isHex(fill)){
    style.backgroundColor=fill
    style.color=luminance(rgb(fill))>.179?'#000':'#fff'
  }else if(['body','accent','muted','danger'].includes(fill)){
    style.backgroundColor='var(--'+fill+')'
    style.color='var(--on)'
  }else if(fill==='surface'){
    style.backgroundColor='var(--paper)'
    style.colorScheme='var(--scheme)'
    style.color='var(--body)'
  }
  // Keep automatic labels and units on the same contrasting ink as the
  // number. An explicit text tone or a nested surface still owns its ink.
  if(style.color)style['--metric-ink']=fill==='surface'?'var(--muted)':'currentColor'
  return <div class={gap==null?'flow':'stack'} data-animate={animate||undefined} {...transfer} style={style}>{children}</div>
}
export const Surface=({tone='surface',pad,gap,radius='lg',children,transfer,animate})=>
  <section {...transfer} class={'surface '+tone+' '+(gap==null?'flow':'stack')+(pad==null?' inset':'')} data-animate={animate||undefined} style={{
    padding:pad==null?undefined:space(pad),gap:space(gap),borderRadius:space(radius,'r-')
  }}>{children}</section>

export function themeStyle({scale,radius,space,accent}){
  const style={}
  if(Number.isFinite(scale))style['--scale']=scale
  if(Number.isFinite(radius))style['--radius']=radius
  if(Number.isFinite(space))style['--space']=space
  if(['blue','teal','indigo','rose','amber'].includes(accent))style['--accent']='var(--'+accent+')'
  if(isHex(accent))style['--accent']='light-dark('+accentFor(accent,false)+','+accentFor(accent,true)+')'
  if(style['--accent']){
    style['--action']='var(--accent)'
    style['--action-hover']='color-mix(in srgb,var(--accent),var(--fg) 15%)'
    style['--on-action']='var(--on)'
  }
  return style
}

export function Theme(props){
  const {context,scheme,children}=props
  const style=themeStyle(props)
  if(Number.isFinite(props.scale))style.fontSize='var(--text)'
  // display:contents keeps the boxes flat, but direct-child CSS selectors
  // still see this node. Pass the outer layout through nested scopes too.
  const scope=context==='equal'?' in-row in-equal':
    context==='flow'||context==='standalone'?' flow':context?' in-'+context:''
  const Tag=props.inline||context==='inline'?'span':'div'
  return <Tag class={'theme'+scope} data-theme={scheme} style={style}>{children}</Tag>
}
