import { current, connect } from './connection.js'
import { assistantFences, completeFence, liveSource, continuesMessage, pendingAppend } from './markdown.js'
import { mountFrame } from './frame.js'
import { liveConfig } from './live.js'
import { liveSlot, maxActive } from './live-slot.js'

const rowSelector = '[data-chat-flow-kind="assistant-step"][data-chat-node-key]'
const exclude = '[data-chat-group-part="reasoning"],[data-tool],[data-sidebar-chat],[data-sidebar-right-session],[data-sidebar-right-panel],[data-panel-conversation],[data-plugin-panel]'
const blocks = '.md-code-block,.code-block,.code-block-small'
function surfaces(row) {
  const unique = new Set()
  for (const pre of row.querySelectorAll('pre')) {
    if (pre.closest(exclude) || pre.closest(rowSelector) !== row) continue
    const block = pre.closest(blocks) || pre.closest('[data-code-block-content]')?.parentElement
    if (block) unique.add(block)
  }
  return [...unique]
}
function element(tag, parent, text) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  parent.append(el)
  return el
}

function loading(block) {
  const root = document.createElement('div')
  const old = block.style.display
  root.dataset.genui = 'loading'
  root.textContent = '正在生成视图…'
  root.setAttribute('role','status')
  root.style.cssText = 'font-size:14px;opacity:.75;margin:14px 0'
  block.style.display = 'none'
  block.after(root)
  return {
    root, loading:true, theme(){},
    dispose() {root.remove(); block.style.display = old}
  }
}

function mount(block, row, index, html, watcher) {
  const root = document.createElement('div')
  root.dataset.genui = 'view'
  root.style.cssText = 'margin:12px 0;min-width:0;width:100%;color:inherit;font:inherit'
  const old = block.style.display
  block.style.display = 'none'
  block.after(root)
  const stage = element('div', root)
  const status = element('div', root)
  status.style.cssText = 'font:12px/1.5 system-ui;color:var(--dsw-alias-label-secondary,#565f6e);display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:4px 3px 0'
  const warning = element('span',status)
  warning.setAttribute('role','status')
  const info = element('details',status)
  info.hidden = true
  const summary = element('summary',info,'随下一条消息附带')
  summary.style.cursor = 'pointer'
  const preview = element('div',info)
  preview.style.cssText = 'max-height:140px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary,inherit)'
  const entry = {
    row, index,
    show(value) {
      info.hidden = !value
      clear.hidden = !value
      preview.textContent = value ? JSON.stringify(JSON.parse(value),null,2) : ''
    },
    fail(text) {warning.textContent = text},
    visible() {
      return !!stage.getClientRects().length && !stage.closest('[inert],[hidden],[aria-hidden=true],[aria-disabled=true]') &&
        (stage.checkVisibility ? stage.checkVisibility({opacityProperty:true,visibilityProperty:true})
          : getComputedStyle(stage).visibility === 'visible')
    }
  }
  function button(text, action) {
    const button = element('button', status, text)
    button.type = 'button'
    button.style.cssText = 'font:inherit;cursor:pointer;background:transparent;color:inherit;padding:2px 0;border:none'
    button.onclick = action
    return button
  }
  let instance
  const clear = button('移除', ()=>watcher.state.clear(entry))
  clear.hidden = true
  const source = button('源码', ()=>{
    const show = !stage.hidden
    stage.hidden = show
    if (show) watcher.state.clear(entry)
    block.style.display = show ? old : 'none'
    source.textContent = show ? '返回视图' : '源码'
  })
  source.style.marginInlineStart = 'auto'
  function run() {
    watcher.state.clear(entry)
    instance?.dispose()
    warning.textContent = ''
    stage.hidden = false
    block.style.display = 'none'
    source.textContent = '源码'
    instance = mountFrame(stage, html, (state,title)=>{
      watcher.change(entry, state, title)
    }, message=>{watcher.state.clear(entry);entry.fail(message)})
  }
  button('重置',run)
  run()
  return {
    root, html, watcher,
    theme:()=>instance.theme(),
    dispose() {
      watcher.state.clear(entry)
      instance.dispose()
      root.remove()
      block.style.display = old
    }
  }
}

// During live reload two Cordis lifecycles may briefly overlap on one DOM.
const owner = Symbol.for('@changfenhuang/dsh-genui/renderer')
const local = {state:{clear(entry){entry.show(null)}},change(entry,value){
  if (value) entry.fail('当前选择仅在本地生效')
}}
export function apply(ctx) {
  document[owner]?.()
  let disposed = false
  const parsed = new WeakMap()
  const mounts = new Map()
  const live = new Map(), active = new Set()
  let options, requesting=false
  function acquire(root) {
    if (active.size>=maxActive) return false
    active.add(root)
    return true
  }
  const release=root=>active.delete(root)
  const connection = connect(ctx)
  const media = matchMedia('(prefers-color-scheme: dark)')
  let tick, chat, unsubscribe
  function scan() {
    tick = 0
    if (disposed) return
    const id = current(ctx)
    connection.prune()
    let watcher
    const source = id && ctx.get('uiConversation', false)?.binding(id)?.target('chat')
    if (source !== chat) {
      unsubscribe?.()
      chat = source
      unsubscribe = chat?.subscribe(schedule)
    }
    const snapshot = source?.getSnapshot()
    const keep = new Set(), retained = new Set()
    const watch = ()=>{
      if (!watcher) {
        try {watcher=connection.watch(id)} catch {}
        watcher ??= local
      }
      return watcher
    }
    if (id && snapshot) for (const row of document.querySelectorAll(rowSelector)) {
      if (row.closest(exclude)) continue
      const node = snapshot.nodes.get(row.dataset.chatNodeKey)
      if (node?.kind !== 'assistant-step') continue
      const running = node.data.status === 'running'
      const hasCode = !!row.querySelector('pre')
      if (!hasCode && (!running || requesting)) continue
      const items = assistantFences(node,parsed,row)
      // Start only the small config read at the opening fence. Assets and
      // execution still require agreement with the mounted code surface.
      if (!requesting && items.some(item=>item.live)) {
        requesting=true
        liveConfig().catch(()=>null).then(value=>{
          if (disposed) return
          options=value??null
          // Verify the latest snapshot and its mounted code again immediately.
          // Do not spend another frame waiting for the first Worker to start.
          cancelAnimationFrame(tick)
          scan()
        })
      }
      if (!hasCode || !items.some(item => item.lang === 'dsh-ui' || item.live)) continue
      surfaces(row).forEach((block, index) => {
        const item = items[index]
        if (item?.live) {
          const key=JSON.stringify([id,row.dataset.chatNodeKey,item.part,item.start,index])
          if (retained.has(key)) return
          let slot=live.get(key)
          const rendered=block.querySelector('pre')?.textContent
          const verified=liveSource(item,rendered,node.data.status)
          if (!verified) {
            // A single scan of grace for the same still-running surface.
            // No new code or pending share is accepted during this scan.
            if (slot?.running && !slot.waiting && slot.block===block && slot.root.isConnected &&
                (running ? slot.anchor===node.anchorSeq : node.data.status==='settled') &&
                pendingAppend(slot.source,item,rendered)) {
              slot.waiting=true
              retained.add(key)
              schedule()
            }
            return
          }
          if (options===undefined) {
            // Keep raw program text from flashing while the local feature
            // flags are on their way. Disabled profiles restore the block.
            if (!mounts.has(block)) mounts.set(block,loading(block))
            keep.add(block)
            return
          }
          if (!options) return
          mounts.get(block)?.dispose()
          mounts.delete(block)
          const bridge=options.share && watch()!==local ? watcher : undefined
          if (slot && (slot.watcher!==bridge ||
              !continuesMessage(slot,block,node.anchorSeq,running,verified))) {
            slot.dispose()
            slot=null
          }
          if (!slot) {
            slot=liveSlot(block,row,index,bridge,acquire,release)
            live.set(key,slot)
          }
          slot.anchor=node.anchorSeq
          slot.waiting=false
          slot.running=running
          slot.update(verified,block,row)
          retained.add(key)
          return
        }
        if (item?.lang !== 'dsh-ui') return
        const existing = mounts.get(block)
        const closed = completeFence(item,node.data.status)
        if (!closed && running) {
          if (!existing?.loading || !existing.root.isConnected) {
            existing?.dispose()
            mounts.set(block, loading(block))
          }
          keep.add(block)
          return
        }
        if (!closed || !item.html.trimStart().startsWith('<')) return
        // Different tabs/sessions may reuse an assistant node key. Only take
        // over a code surface that actually contains this response.
        if (block.querySelector('pre')?.textContent.trim() !== item.html.trim()) return
        // Plain replies and streaming placeholders never subscribe to the composer.
        watch()
        if (!existing?.root.isConnected || existing.html !== item.html || existing.watcher !== watcher) {
          existing?.dispose()
          mounts.set(block, mount(block, row, index, item.html, watcher))
        }
        keep.add(block)
      })
    }
    for (const [block,view] of mounts) if (!keep.has(block)) {
      view.dispose()
      mounts.delete(block)
    }
    for (const [key,slot] of live) if (!retained.has(key)) {
      slot.dispose()
      live.delete(key)
    }
  }
  function schedule() {if (!disposed) tick ||= requestAnimationFrame(scan)}
  const dom = new MutationObserver(records=>{
    if (records.some(r=>{
      const el=r.target instanceof Element ? r.target : r.target.parentElement
      return !el?.closest('[data-genui]') && (r.type==='childList' || el?.closest('pre'))
    })) schedule()
  })
  dom.observe(document.body,{childList:true, characterData:true, subtree:true})
  const theme = ()=>{
    for (const view of mounts.values()) view.theme()
    for (const slot of live.values()) slot.theme()
  }
  const changes = new MutationObserver(theme)
  for (const node of [document.documentElement, document.body]) {
    changes.observe(node,{attributes:true,attributeFilter:['class','data-ds-dark-theme','data-ds-light-theme','data-theme','style']})
  }
  media.addEventListener('change', theme)
  const unList = ctx.sessions.list.subscribe(schedule)
  schedule()
  function dispose() {
    if (disposed) return
    disposed = true
    if (document[owner] === dispose) delete document[owner]
    unList(); unsubscribe?.(); dom.disconnect(); changes.disconnect()
    media.removeEventListener('change', theme)
    cancelAnimationFrame(tick)
    connection.dispose()
    for (const view of mounts.values()) view.dispose()
    mounts.clear()
    for (const slot of live.values()) slot.dispose()
    live.clear()
  }
  document[owner] = dispose
  return dispose
}
window.__ModuleLoader__.load({
  id: '@changfenhuang/dsh-genui',
  factory: () => ({inject: ['sessions'], apply})
})
