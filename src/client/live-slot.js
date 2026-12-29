import { liveSession } from './live.js'

// Each running fragment owns a worker and a VM, even when off screen.
export const maxActive=6

// Only the parent owns the source/reset buttons and any sharing affordances.
// The same slot can outlive a Markdown code node while its text is appended.
export function liveSlot(block, row, index, watcher, acquire, release) {
  function element(tag,parent,text) {
    const el=document.createElement(tag)
    if (text) el.textContent=text
    parent?.append(el)
    return el
  }
  const root=element('div')
  root.dataset.genui='live'
  root.style.cssText='display:flow-root;margin:16px 0;min-width:0;width:100%;color:inherit;font:inherit'
  const fault=element('details',root)
  fault.hidden=true
  fault.style.cssText='font:inherit;color:var(--dsw-alias-label-secondary,inherit);overflow-wrap:anywhere'
  const summary=element('summary',fault)
  summary.style.cursor='pointer'
  const explanation=element('div',fault)
  const stage=element('div',root)
  // The frame reserves 5px for focus rings. Align its content edge with
  // Markdown, without expanding the document at the edge of the viewport.
  stage.style.marginBlockStart='-5px'
  const align=new ResizeObserver(()=>{
    const {left,right}=root.getBoundingClientRect()
    const safe=Math.max(0,Math.min(5,left,document.documentElement.clientWidth-right))
    stage.style.marginInline=-safe+'px'
    session?.theme()
  })
  align.observe(root)
  const bar=element('div',root)
  // The menu alone fits in the inter-paragraph space. Restore the full
  // gap for messages, sharing controls and an expanded menu.
  bar.style.cssText='font:inherit;font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary,inherit);display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;margin:0'
  function button(text,run) {
    const b=element('button',bar,text)
    b.type='button'
    b.style.cssText='font:inherit;cursor:pointer;background:transparent;color:inherit;padding:4px 0;border:none'
    b.onclick=run
    return b
  }
  const status=element('span',bar)
  status.setAttribute('role','status')
  const selection=element('span',bar)
  const attach=button('随下条消息附带',e=>{
    if (!e.isTrusted) return
    const data=session?.confirm()
    if (data) watcher?.change(entry,data,'交互内容')
  })
  const remove=button('移除',()=>{session?.reset();ui.revoke()})
  attach.style.cssText+=';font-weight:550;border:1px solid var(--dsw-alias-border-l2,#b7c4d5);padding:4px 10px;border-radius:9px;color:var(--dsw-alias-label-primary,inherit)'
  let session, next, offer='', confirmed=false, failed=false, snapshot=false, showing=false, old
  function display() {
    stage.hidden=showing || (failed && !(snapshot && fault.open))
    source.textContent=showing?(failed || !session?'收起源码':'返回视图'):'源码'
    block.style.display=showing?old:'none'
  }
  fault.ontoggle=display
  const source=button('源码',()=>{
    showing=!showing
    if (showing) session?.reset()
    display()
    refresh()
  })
  const reset=button('重置',run)
  const entry={
    row,index,
    visible() {
      return !showing && !failed && stage.getClientRects().length>0 &&
        !stage.closest('[inert],[hidden],[aria-hidden=true],[aria-disabled=true]') &&
        (stage.checkVisibility ? stage.checkVisibility({opacityProperty:true,visibilityProperty:true}) :
          getComputedStyle(stage).visibility==='visible')
    },
    show(value) {
      confirmed=!!value
      if (!value) session?.cleared()
      refresh()
    },
    fail(message) {status.textContent=message},
    recheck:data=>session?.recheck(data)
  }
  const ui={
    row:()=>entry.row,
    visible:entry.visible,
    offer(value) {offer=value;refresh()},
    revoke() {watcher?.state.clear(entry)},
    painted() {
      if (root.dataset.state==='partial') return
      if (root.dataset.state!=='ready') status.textContent=''
      root.dataset.state='ready'
    },
    notice(message,partial) {
      if (partial) root.dataset.state='partial'
      else if (root.dataset.state==='partial') root.dataset.state='ready'
      if (status.textContent!==message) status.textContent=message
    },
    fail(message,hasFrame) {
      failed=true
      snapshot=hasFrame
      ui.revoke()
      release(root)
      root.dataset.state='failed'
      status.textContent=''
      summary.textContent=hasFrame?'交互已停止，查看上次画面':'交互内容未能显示，查看原因'
      explanation.textContent=message+(hasFrame?'。画面只读，之前的选择已撤销。':'')
      fault.hidden=false
      reset.textContent='重试'
      arrange()
    }
  }
  function refresh() {
    const available=offer && watcher && !failed && !showing && next?.settled
    attach.hidden=!available || confirmed
    remove.hidden=!available
    const label=available ? (confirmed?'下条消息将附带 · ':'')+offer : ''
    if (selection.textContent!==label) selection.textContent=label
    // A terminal slot has no following paragraph margin to borrow.
    const margin=root.nextElementSibling && !available && !menu.open?'-14px':'0px'
    if(menu.style.marginBlockEnd!==margin)menu.style.marginBlockEnd=margin
  }
  function stop() {
    session?.dispose()
    session=undefined
    ui.revoke()
    release(root)
    failed=snapshot=showing=fault.open=false
    fault.hidden=true
    offer=''
  }
  function run() {
    if (!next) return
    reset.hidden=false
    stop()
    if (!acquire(root)) {
      status.textContent=`已打开 ${maxActive} 个交互片段。关闭一个后可加载此处。`
      reset.textContent='加载'
      root.dataset.state='paused'
      arrange()
      return
    }
    reset.textContent='重置'
    root.dataset.state='loading'
    status.textContent=next.phase==='open'?'正在生成…':'正在加载…'
    session=liveSession(stage,ui)
    arrange()
    session.update(next)
  }
  const pause=button('关闭视图',()=>{
    stop()
    status.textContent='已释放此片段的本地状态'
    reset.textContent='重新加载'
    root.dataset.state='paused'
    arrange()
  })
  pause.title='释放计算环境和本地编辑'
  const menu=element('details',bar)
  menu.style.cssText='margin-inline-start:auto;align-self:flex-start;text-align:end'
  const more=element('summary',menu,'•••')
  more.style.cssText='cursor:pointer;list-style:none;padding:2px 5px;letter-spacing:2px;border-radius:8px;color:var(--dsw-alias-label-tertiary,inherit)'
  more.onpointerenter=()=>{more.style.background='var(--dsw-alias-interactive-bg-hover,#80808018)'}
  more.onpointerleave=()=>{more.style.background=''}
  more.setAttribute('aria-label','视图选项')
  more.title='视图选项'
  const actions=element('div',menu)
  actions.style.cssText='display:flex;gap:16px;align-items:center'
  actions.append(source,reset,pause)
  actions.onclick=()=>{menu.open=false}
  menu.ontoggle=refresh
  menu.addEventListener('keydown',e=>{
    if (e.key==='Escape') {menu.open=false;more.focus()}
  })
  // Make the retry path directly accessible while computation is paused.
  function arrange() {
    menu.open=false
    menu.hidden=failed || !session
    if (menu.hidden) bar.append(source,reset)
    else actions.prepend(source,reset)
    display()
    refresh()
  }
  const observer=new IntersectionObserver(entries=>{
    if (entries.some(e=>e.isIntersecting)) {
      observer.disconnect()
      run()
    }
  },{rootMargin:'300px'})
  old=block.style.display
  block.style.display='none'
  block.after(root)
  reset.hidden=true
  observer.observe(root)
  refresh()
  return {
    root, watcher,
    get block(){return block},
    get source(){return next},
    update(value,target,container) {
      if (target!==block || !root.isConnected) {
        block.style.display=old
        block=target
        entry.row=container
        old=block.style.display
        if (!showing) block.style.display='none'
        if (root.previousElementSibling!==block) {
          if (root.isConnected && block.parentElement.moveBefore) block.parentElement.moveBefore(root,block.nextSibling)
          else {
            block.after(root)
            session?.reattach()
          }
        }
      }
      next=value
      if (next.phase==='open' && !session && !failed && !root.dataset.state) {
        observer.disconnect()
        run()
      }
      session?.update(next)
      refresh()
    },
    theme:()=>session?.theme(),
    dispose() {
      observer.disconnect()
      align.disconnect()
      stop()
      block.style.display=old
      root.remove()
    }
  }
}
