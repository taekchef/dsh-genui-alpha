// Private renderers for the Select and Field extension proposals.
import {useId,useRef,useState,useLayoutEffect} from 'preact/hooks'

const asKey = k => typeof k + '-' + String(k)
const isIME = (e, composing) => composing.current || e.isComposing || e.keyCode===229
const plain = s => String(s).normalize('NFKC').toLocaleLowerCase('zh-CN').trim()

export function SearchSelect({label,options,value,onChange,multiple=false,disabled=false}) {
  const root=useRef(), input=useRef(), list=useRef(), composing=useRef(false)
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
  const matches=options.filter(o=>plain(name(o)).includes(plain(query)))
  const available=matches.filter(o=>!o.disabled)
  const active=available.find(o=>o.value===cursor)
  const ids=new Map(options.map((o,i)=>[o.value,uid+'-opt-'+i]))
  const itemId=o=>ids.get(o.value)
  const close=()=>{
    setOpen(false);move(null);setQuery('')
    if(input.current&&!composing.current)input.current.value=''
  }
  const filter=text=>{setQuery(text);move(null);say('');setOpen(true);if(list.current)list.current.scrollTop=0}
  function choose(o) {
    if(disabled||o.disabled||composing.current)return
    const exists=selected.has(o.value)
    if(multiple)onChange(exists?activeKeys.filter(k=>k!==o.value):activeKeys.concat(o.value))
    else if(!exists)onChange(o.value)
    say((exists&&multiple?'已移除 ':'已选择 ')+name(o))
    input.current.focus({preventScroll:true})
    close()
  }
  function keysDown(e){
    if(isIME(e,composing)||disabled)return
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      setOpen(true)
      const dir=e.key==='ArrowDown'?1:-1
      const i=available.indexOf(active)
      const next=i<0?(dir>0?0:available.length-1):(i+dir+available.length)%available.length
      move(available[next]?.value??null)
    }else if(showing&&e.key==='Enter'){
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
  useLayoutEffect(()=>{
    if(!showing||!active||!list.current)return
    const panel=list.current
    const node=panel.querySelector('[data-current=true]')
    if(node){
      const box=panel.getBoundingClientRect(),target=node.getBoundingClientRect()
      if(target.bottom>box.bottom)panel.scrollTop+=target.bottom-box.bottom
      else if(target.top<box.top)panel.scrollTop-=box.top-target.top
    }
  },[showing,cursor,query])
  useLayoutEffect(()=>{if(disabled)close()},[disabled])
  return <div ref={root} class="ed-select">
    <div class="ed-heading"><label htmlFor={uid}>{label}</label>{multiple&&<span>已选 {activeKeys.length} 项</span>}</div>
    {activeKeys.length>0&&<div class="ed-tags">{activeKeys.map(k=>{
      const o=byKey.get(k)
      return multiple?<button type="button" class="ed-chip" key={asKey(k)} disabled={disabled}
        aria-label={'移除 '+name(o)} onClick={()=>choose(o)}
        onKeyDown={e=>{if((e.key==='Delete'||e.key==='Backspace')&&!e.repeat){e.preventDefault();choose(o)}}}>
        <span>{name(o)}</span><svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.6" fill="none" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg>
      </button>:<span class="ed-selected" key={asKey(k)}>{name(o)}</span>
    })}</div>}
    <div class="ed-box">
      <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input id={uid} ref={input} role="combobox" type="text" autoComplete="off" disabled={disabled}
        placeholder="输入名称筛选" aria-expanded={showing} aria-autocomplete="list"
        aria-controls={id} aria-activedescendant={showing&&active?itemId(active):undefined}
        onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
        onKeyDown={keysDown} onBlur={close}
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
        <svg width="16" height="16" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.6" fill="none" aria-hidden="true"><path d="m4 7 6 6 6-6"/></svg>
      </button>
    </div>
    <div class="ed-panel" hidden={!showing}>
      <div ref={list} role="listbox" id={id} aria-label={label} aria-multiselectable={multiple||undefined}>
        {matches.map(o=><div key={asKey(o.value)} id={itemId(o)} role="option" aria-selected={selected.has(o.value)}
          aria-disabled={!!o.disabled} data-current={o===active?'true':'false'}
          onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(o)}>
          <span>{o.label}</span><small>{detail(o)}</small><b aria-hidden="true">{selected.has(o.value)?'✓':''}</b>
        </div>)}
      </div>
      {!matches.length&&<div class="ed-none">没有匹配项，换个关键词试试。</div>}
    </div>
    <span role="status" class="ed-vh">{spoken||(showing?'找到 '+available.length+' 个可选项':'')}</span>
    {activeKeys.length!==keys.length&&<div role="alert" class="error">有选项已失效，请重新选择。</div>}
  </div>
}

export function MultiField({label,value,onChange,rows=4,disabled,readOnly,error,onCommit}) {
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
  return <div class="ed-multiline">
    <div class="ed-heading"><label htmlFor={id}>{label}</label>
      <span id={id+'-count'}>{shown.split('\n').length} 行 · {Array.from(shown).length} 个字符</span>
    </div>
    <textarea ref={node} id={id} rows={rows} defaultValue={initial.current} disabled={disabled} readOnly={readOnly}
      aria-invalid={!!problem} aria-describedby={id+'-count'+(problem?' '+id+'-error':'')}
      oncompositionstart={()=>{composing.current=true}}
      oncompositionend={e=>{composing.current=false;notify(e.currentTarget.value)}}
      onInput={e=>{if(!isIME(e,composing))notify(e.currentTarget.value)}}
      onKeyDown={e=>{
        if(!onCommit||disabled||readOnly||isIME(e,composing)||e.key!=='Enter'||!(e.ctrlKey||e.metaKey))return
        e.preventDefault()
        if(!problem)onCommit(e.currentTarget.value)
      }}/>
    {problem&&<span id={id+'-error'} class="error" role="alert">{problem}</span>}
  </div>
}
