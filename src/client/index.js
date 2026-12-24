import { current, connect } from './connection.js'
import { assistantFences } from './markdown.js'
import { mountFrame } from './frame.js'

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
    visible() {return !!stage.getClientRects().length && !stage.closest('[inert],[hidden],[aria-hidden=true]')}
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
      if (entry.visible()) watcher.change(entry, state, title)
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
export function apply(ctx) {
  document[owner]?.()
  let disposed = false
  const parsed = new WeakMap()
  const mounts = new Map()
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
    const keep = new Set()
    if (id && snapshot) for (const row of document.querySelectorAll(rowSelector)) {
      if (row.closest(exclude) || !row.querySelector('pre')) continue
      const node = snapshot.nodes.get(row.dataset.chatNodeKey)
      if (node?.kind !== 'assistant-step') continue
      const running = node.data.status === 'running'
      let items = parsed.get(node)
      if (!items) {
        items = assistantFences(node)
        if (!running) parsed.set(node, items)
      }
      if (!items.some(item => item.lang === 'dsh-ui')) continue
      surfaces(row).forEach((block, index) => {
        const item = items[index]
        if (item?.lang !== 'dsh-ui') return
        const existing = mounts.get(block)
        if (!item.closed && running) {
          if (!existing?.loading || !existing.root.isConnected) {
            existing?.dispose()
            mounts.set(block, loading(block))
          }
          keep.add(block)
          return
        }
        if (!item.closed || !item.html.trimStart().startsWith('<')) return
        // Different tabs/sessions may reuse an assistant node key. Only take
        // over a code surface that actually contains this response.
        if (block.querySelector('pre')?.textContent.trim() !== item.html.trim()) return
        // Plain replies and streaming placeholders never subscribe to the composer.
        watcher ??= connection.watch(id)
        if (!watcher) return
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
  }
  function schedule() {if (!disposed) tick ||= requestAnimationFrame(scan)}
  const dom = new MutationObserver(records=>{
    if (records.some(r=>!r.target.parentElement?.closest('[data-genui]') &&
        !(r.target instanceof Element && r.target.closest('[data-genui]')))) schedule()
  })
  dom.observe(document.body,{childList:true, subtree:true})
  const theme = ()=>{for (const view of mounts.values()) view.theme()}
  const changes = new MutationObserver(theme)
  for (const node of [document.documentElement, document.body]) {
    changes.observe(node,{attributes:true,attributeFilter:['class','data-ds-dark-theme','data-theme','style']})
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
  }
  document[owner] = dispose
  return dispose
}
window.__ModuleLoader__.load({
  id: '@changfenhuang/dsh-genui',
  factory: () => ({inject: ['sessions','conversation','connection'], apply})
})
