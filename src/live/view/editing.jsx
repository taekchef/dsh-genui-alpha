import {useId,useRef,useState,useLayoutEffect} from 'preact/hooks'
import {Icon} from './icons.jsx'

const asKey = k => typeof k + '-' + String(k)
const isIME = (e, composing) => composing.current || e.isComposing || e.keyCode===229
const plain = s => String(s).normalize('NFKC').toLocaleLowerCase('zh-CN').trim()
export function filterChoices(options,query,name){
  const keyword=plain(query)
  return keyword?options.filter(o=>plain(name(o)).includes(keyword)):options
}
export const SearchIcon=()=> <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>

// Answer frames cannot paint outside their bounds. A list can scroll, but
// a calendar or time picker needs enough room for the entire panel.
export function usePanel(showing,close,whole=false){
  const ref=useRef()
  useLayoutEffect(()=>{
    if(!showing)return
    const panel=ref.current
    // Start fresh on open. While picking multiple items, new chips can
    // change frame height. Keep this menu on the same side if it still fits.
    delete panel.dataset.side
    panel.style.removeProperty('--menu-room')
    const place=()=>{
      const rect=panel.previousElementSibling.getBoundingClientRect()
      const above=rect.top-10,below=innerHeight-rect.bottom-10
      const side=panel.dataset.side
      const need=whole?panel.offsetHeight:108
      const keepSide=side==='above'?above>=need:side==='below'&&below>=need
      const up=keepSide?side==='above':below<(whole?need:Math.min(230,panel.scrollHeight))&&above>below
      const room=up?above:below
      panel.dataset.side=room<need?'inline':up?'above':'below'
      panel.style.setProperty('--menu-room',room<need?'220px':Math.floor(room-8)+'px')
    }
    place()
    // Expanding an inline menu itself resizes the iframe. Don't alternate
    // between a popup and an inline menu as a result of that resize.
    const resize=()=>{if(panel.dataset.side!=='inline')place()}
    const observer=whole?new ResizeObserver(resize):null
    observer?.observe(panel)
    window.addEventListener('resize',resize)
    window.addEventListener('blur',close)
    return ()=>{
      observer?.disconnect()
      window.removeEventListener('resize',resize)
      window.removeEventListener('blur',close)
    }
  },[showing])
  return ref
}

export function MenuSelect({label,options,value,onChange,multiple=false,searchable=false,disabled=false}) {
  const root=useRef(), input=useRef(), list=useRef(), composing=useRef(false)
  const compact=!searchable&&!multiple, prefix=useRef({at:0,text:''})
  const uid=useId(), [open,setOpen]=useState(false), [query,setQuery]=useState('')
  const [cursor,move]=useState(null),[spoken,say]=useState('')
  const id=uid+'-items', showing=open&&!disabled
  const keys=multiple?value:(value==null?[]:[value])
  const byKey=new Map(options.map(o=>[o.value,o]))
  const activeKeys=keys.filter(k=>byKey.has(k)&&!byKey.get(k).disabled)
  const selected=new Set(activeKeys)
  const duplicate=new Set(),labels=new Set()
  for(const o of options){if(labels.has(o.label))duplicate.add(o.label);labels.add(o.label)}
  const detail=o=>o.detail||(duplicate.has(o.label)?String(o.value):'')
  const name=o=>o.label+(detail(o)?' · '+detail(o):'')
  const current=!multiple&&activeKeys.length>0?name(byKey.get(activeKeys[0])):''
  const matches=filterChoices(options,query,name)
  const available=matches.filter(o=>!o.disabled)
  const active=available.find(o=>o.value===cursor)
  const ids=new Map(options.map((o,i)=>[o.value,uid+'-opt-'+i]))
  const itemId=o=>ids.get(o.value)
  const close=()=>{
    setOpen(false);move(null);setQuery('')
    prefix.current.text=''
    if(!compact&&input.current&&!composing.current)input.current.value=''
  }
  const filter=text=>{setQuery(text);move(null);say('');setOpen(true);if(list.current)list.current.scrollTop=0}
  function choose(o) {
    if(disabled||o.disabled||composing.current)return
    const exists=selected.has(o.value)
    if(multiple)onChange(exists?activeKeys.filter(k=>k!==o.value):activeKeys.concat(o.value))
    else if(!exists)onChange(o.value)
    say((exists&&multiple?'已移除 ':'已选择 ')+name(o))
    input.current.focus({preventScroll:true})
    // Keep a multi-select's query, cursor and scroll position available for
    // the next pick. Removing a tag from a closed menu must not reopen it.
    if(!multiple||!showing)close()
  }
  function keysDown(e){
    if(isIME(e,composing)||disabled)return
    if(compact&&!e.altKey&&!e.metaKey&&!e.ctrlKey){
      if(e.key==='Home'||e.key==='End'){
        e.preventDefault();setOpen(true)
        move(available[e.key==='Home'?0:available.length-1]?.value??null)
        return
      }
      // A select-only combobox still supports the native type-to-find gesture.
      if(e.key.length===1&&e.key!==' '){
        e.preventDefault()
        const now=performance.now(),letter=plain(e.key)
        const last=now-prefix.current.at<700?prefix.current.text:''
        const text=last===letter?letter:last+letter
        prefix.current={at:now,text}
        const start=text.length===1?available.indexOf(active)+1:0
        const match=available.slice(start).concat(available.slice(0,start)).find(o=>plain(o.label).startsWith(text))
        if(match){setOpen(true);move(match.value)}
        return
      }
    }
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      setOpen(true)
      const dir=e.key==='ArrowDown'?1:-1
      const i=available.indexOf(!showing&&compact?byKey.get(value):active)
      const next=i<0?(dir>0?0:available.length-1):(i+dir+available.length)%available.length
      move(available[next]?.value??null)
    }else if(showing&&(e.key==='Enter'||compact&&e.key===' ')){
      e.preventDefault()
      const o=active||(available.length===1?available[0]:null)
      if(o)choose(o)
      else say(available.length?'请用方向键选择一项':'没有可选项')
    }else if(showing&&e.key==='Escape'){
      e.preventDefault();e.stopPropagation();close()
    }else if(e.key==='Backspace'&&multiple&&!e.currentTarget.value&&activeKeys.length){
      // Moving focus first avoids deleting an item when clearing a search.
      e.preventDefault();close()
      const chips=root.current.querySelectorAll('.ed-chip')
      chips[chips.length-1]?.focus()
    }
  }
  const popup=usePanel(showing,close)
  useLayoutEffect(()=>{
    if(!showing||!list.current)return
    const panel=list.current
    const node=panel.querySelector(active?'[data-current=true]':'[aria-selected=true]')
    if(node){
      const box=panel.getBoundingClientRect(),target=node.getBoundingClientRect()
      if(target.bottom>box.bottom)panel.scrollTop+=target.bottom-box.bottom
      else if(target.top<box.top)panel.scrollTop-=box.top-target.top
    }
  },[showing,cursor,query])
  useLayoutEffect(()=>{if(disabled)close()},[disabled])
  const combo={id:uid,role:'combobox',ref:input,disabled,'aria-expanded':showing,
    'aria-describedby':current?uid+'-selection':undefined,'aria-controls':id,
    'aria-activedescendant':showing&&active?itemId(active):undefined,
    onKeyDown:keysDown,onBlur:close}
  return <div ref={root} class="ed-select">
    {!compact&&<div class="ed-heading"><label htmlFor={uid}>{label}</label>{multiple&&<span>已选 {activeKeys.length} 项</span>}</div>}
    {current&&<span class="ed-vh" id={uid+'-selection'}>已选择 {current}</span>}
    <div class="ed-anchor">
      {compact?<div class="select">
        <label htmlFor={uid}>{label}</label>
        <button {...combo} type="button" class="select-box" onClick={e=>{
          if(showing){close();return}
          input.current.focus({preventScroll:true})
          setOpen(true)
          if(!e.detail)move(activeKeys[0]??available[0]?.value??null)
        }}>
          <span>{current||'请选择'}</span><Icon name="chevron-down" size={16}/>
        </button>
      </div>:<div class="ed-box">
        <SearchIcon/>
        <input {...combo} type="text" autoComplete="off"
          placeholder={current||'输入名称筛选'} aria-autocomplete="list"
          onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
          oncompositionstart={()=>{composing.current=true}}
          oncompositionend={e=>{
            composing.current=false
            if(e.currentTarget===document.activeElement)filter(e.currentTarget.value)
            else close()
          }}
          onInput={e=>{if(!isIME(e,composing))filter(e.currentTarget.value)}}/>
        <button type="button" class="ed-toggle" disabled={disabled} tabIndex={-1}
          aria-label={(showing?'收起':'展开')+label+'选项'} aria-controls={id} aria-expanded={showing}
          onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()}
          onClick={()=>{
            if(composing.current)return
            if(showing)close()
            else {input.current.focus();setOpen(true)}
          }}>
          <Icon name="chevron-down" size={16}/>
        </button>
      </div>}
      <div class="ed-panel" ref={popup} hidden={!showing} onMouseDown={e=>e.preventDefault()}>
        <div ref={list} role="listbox" id={id} aria-label={label} aria-multiselectable={multiple||undefined}>
          {showing&&matches.map(o=><div key={asKey(o.value)} id={itemId(o)} role="option" aria-selected={selected.has(o.value)}
            aria-disabled={!!o.disabled} data-current={o===active?'true':'false'}
            onPointerDown={e=>e.preventDefault()} onClick={()=>choose(o)}>
            <span>{o.label}{detail(o)&&<small>{detail(o)}</small>}</span>
            {selected.has(o.value)&&<Icon name="check" size={14}/>}
          </div>)}
        </div>
        {!matches.length&&<div class="ed-none">没有匹配项，换个关键词试试。</div>}
      </div>
    </div>
    {/* New chips grow below the options, so the next pointer target stays put. */}
    {multiple&&activeKeys.length>0&&<div class="ed-tags">{activeKeys.map(k=>{
      const o=byKey.get(k)
      return <button type="button" class="ed-chip" key={asKey(k)} disabled={disabled}
        aria-label={'移除 '+name(o)} onClick={()=>choose(o)}
        onMouseDown={e=>{if(showing)e.preventDefault()}}
        onKeyDown={e=>{if((e.key==='Delete'||e.key==='Backspace')&&!e.repeat){e.preventDefault();choose(o)}}}>
        <span>{name(o)}</span><Icon name="close" size={16}/>
      </button>
    })}</div>}
    <span role="status" class="ed-vh">{spoken||(showing?'找到 '+available.length+' 个可选项':'')}</span>
    {activeKeys.length!==keys.length&&<div role="alert" class="error">有选项已失效，请重新选择。</div>}
  </div>
}

export function TextField({label,value,onChange,rows=1,disabled,readOnly,error,onCommit}) {
  const id=useId(), composing=useRef(false), node=useRef(), last=useRef(value)
  const [over,setOver]=useState(''), initial=useRef(value)
  const limit=4096
  // Keep the same native editor, caret and scroll position during composition.
  useLayoutEffect(()=>{
    if(!composing.current&&last.current!==value){
      last.current=value;setOver('')
      if(node.current.value!==value)node.current.value=value
    }
  },[value])
  function notify(text) {
    if(disabled||readOnly)return
    setOver(text.length>limit?text:'')
    if(text.length>limit||text===last.current)return
    last.current=text
    onChange(text)
  }
  const shown=over||value
  const problem=over?'超出 4096 个 UTF-16 单元，缩短后再更新。':error
  const multiline=rows>1
  const Input=multiline?'textarea':'input'
  return <div class={multiline?'ed-multiline':'field'}>
    <div class="ed-heading"><label htmlFor={id}>{label}</label>
      {multiline&&<span id={id+'-count'}>{shown.split('\n').length} 行 · {Array.from(shown).length} 个字符</span>}
    </div>
    <Input ref={node} id={id} rows={multiline?Math.min(24,rows):undefined} type={multiline?undefined:'text'}
      defaultValue={initial.current} disabled={disabled} readOnly={readOnly} autoComplete="off"
      aria-invalid={!!problem}
      aria-describedby={[multiline?id+'-count':'',problem?id+'-error':''].join(' ').trim()||undefined}
      oncompositionstart={()=>{composing.current=true}}
      oncompositionend={e=>{composing.current=false;notify(e.currentTarget.value)}}
      onInput={e=>{if(!isIME(e,composing))notify(e.currentTarget.value)}}
      onKeyDown={e=>{
        if(!onCommit||disabled||readOnly||isIME(e,composing)||e.key!=='Enter')return
        if(multiline&&!(e.ctrlKey||e.metaKey))return
        e.preventDefault()
        if(!problem)onCommit(e.currentTarget.value)
      }}/>
    {problem&&<span id={id+'-error'} class="error" role="alert">{problem}</span>}
  </div>
}
