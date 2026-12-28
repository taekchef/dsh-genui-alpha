// Local moves use opaque node IDs. A remote destination only ever sees
// a group and a single-use ticket, never the other frame's data or DOM.
export function transferAttrs(id,p,events){
  const pick=!p.disabled && p.drag!==undefined, place=!p.disabled && events.includes('onDrop')
  return {
    role:'button',tabindex:pick||place?0:undefined,'aria-label':p.label,
    'data-pick':pick?id:undefined,'data-place':place?id:undefined,
    'data-drop-group':p.dropGroup,
    'aria-disabled':!pick&&!place?true:undefined,'aria-pressed':pick?false:undefined,
    'aria-description':pick?'拖动，或先选取再选择放置位置。按 Esc 取消。':'选取物品后可放在这里。'
  }
}

// Keep input, viewport and Scene gestures independent even inside a transfer.
const owner='button,input,select,textarea,label,summary,[role=button],[role=slider],[data-drag],.vpWindow.enabled,.duo-hit'
const item=el=>el?.closest(owner)
const name=el=>el.getAttribute('aria-label')
const active=el=>el?.isConnected && el.getClientRects().length &&
  !el.closest('[hidden],[inert],[aria-hidden=true],[aria-disabled=true],:disabled') &&
  (el.checkVisibility?el.checkVisibility({opacityProperty:true,visibilityProperty:true}):getComputedStyle(el).visibility==='visible')

// One controller per isolated frame, shared by layout boxes and SVG groups.
// Movement, highlighting and cancellation are local. Only a drop emits input.
export function installTransfer(root,send,pick=()=>{}){
  let selected, incoming, gesture, over, status, suppress=false
  // A viewport can temporarily hide its handles without a new VM frame.
  const changes=new MutationObserver(()=>sync())
  const canDrop=el=>el?.dataset.place && el!==selected?.el &&
    (selected||incoming) && el.dataset.dropGroup===(selected||incoming).group
  function mark(){
    const choosing=!!(selected||incoming)
    const marked=root.hasAttribute('data-picking')
    if(!choosing&&!marked)return
    if(choosing!==marked){
      root.toggleAttribute('data-picking',choosing)
      if(choosing)changes.observe(root,{subtree:true,childList:true,
        attributeFilter:['data-place','data-pick','data-drop-group','hidden','inert']})
      else changes.disconnect()
    }
    for(const el of root.querySelectorAll('[data-place],[data-can-drop]')){
      el.toggleAttribute('data-can-drop',!!canDrop(el))
    }
  }
  function announce(text){
    if(!status){
      status=document.createElement('div')
      status.className='transfer-status'
      status.setAttribute('role','status')
      document.body.append(status)
    }
    status.textContent=text
  }
  function highlight(el){
    if(el===over)return
    over?.removeAttribute('data-drop-target')
    over=el
    over?.setAttribute('data-drop-target','')
  }
  function choose(el,remote){
    unselect()
    const {pick:id,dropGroup:group}=el.dataset
    selected={el,id,group,shared:remote&&!!group}
    el.setAttribute('aria-pressed','true')
    mark()
    announce('已选取'+name(el)+'，请选择放置位置。')
    if(selected.shared)pick(id)
  }
  function unselect(notify=true){
    if(!selected&&!incoming)return
    const shared=selected?.shared||incoming
    if(selected?.el.dataset.pick)selected.el.setAttribute('aria-pressed','false')
    selected=incoming=null
    mark()
    if(notify&&shared)pick(null)
  }
  function clear(){
    if(gesture){
      const {el,pointer,preview}=gesture
      gesture=null
      suppress=true
      preview?.remove()
      if(el.hasPointerCapture(pointer))el.releasePointerCapture(pointer)
    }
    highlight(null)
    unselect()
  }
  const valid=g=>active(g.el)&&g.el.dataset.pick===g.id&&g.el.dataset.dropGroup===g.group
  function drop(el){
    if(!canDrop(el)||!active(el))return clear()
    if(incoming){
      const {ticket}=incoming
      unselect(false)
      send({target:el.dataset.place,kind:'onDrop',value:null,ticket})
      return
    }
    const from=selected
    clear()
    if(!valid(from))return
    send({target:el.dataset.place,kind:'onDrop',value:from.id})
    announce(name(from.el)+'，放置位置为'+name(el))
  }
  function activate(el){
    if(!active(el))return
    if(el===selected?.el)clear()
    else if(canDrop(el))drop(el)
    else if(el.dataset.pick)choose(el,true)
  }
  function start(e){
    if(!e.isTrusted)return
    // Some browsers route pointerup to the next isolated frame despite
    // capture. A fresh press of that pointer supersedes the abandoned drag.
    if(gesture?.pointer===e.pointerId)clear()
    suppress=false
    if(gesture)return clear()
    const el=item(e.target)
    if(!el?.dataset.pick||!e.isPrimary||e.button!==0||!active(el))return
    el.setPointerCapture(e.pointerId)
    gesture={el,id:el.dataset.pick,group:el.dataset.dropGroup,pointer:e.pointerId,x:e.clientX,y:e.clientY}
  }
  function move(e){
    const g=gesture
    if(!g||g.pointer!==e.pointerId)return
    if(e.type==='pointermove'&&e.buttons===0)return clear()
    const {clientX:x,clientY:y}=e
    if(!g.preview){
      if(Math.hypot(x-g.x,y-g.y)<5)return
      if(!valid(g))return clear()
      choose(g.el)
      const badge=g.preview=document.createElement('div')
      badge.className='transfer-preview'
      badge.setAttribute('aria-hidden','true')
      badge.textContent=name(g.el)
      document.body.append(badge)
      g.width=badge.offsetWidth
    }
    // Capture keeps events coming outside the source. Hit-test the actual
    // painted destination under the pointer, including transformed SVG.
    const hit=document.elementFromPoint(x,y)
    const target=hit?.closest('[data-place],[aria-disabled=true],:disabled')
    highlight(!g.el.contains(hit)&&canDrop(target)&&active(target)?target:null)
    const left=Math.max(4,Math.min(x-g.width/2,innerWidth-g.width-4))
    g.preview.style.transform='translate('+left+'px,'+(y<42?y+10:y-40)+'px)'
  }
  function finish(e){
    if(!e.isTrusted)return
    if(e.pointerId!==gesture?.pointer)return
    move(e)
    if(gesture?.preview)return drop(over)
    const el=gesture?.el
    gesture=null
    if(el && e.pointerType==='touch'){
      // Mobile browsers can omit a synthesized click just after a drag.
      suppress=true
      activate(el)
    }
  }
  function cancel(e){
    if(e.pointerId===gesture?.pointer)clear()
  }
  root.addEventListener('pointerdown',start)
  root.addEventListener('pointermove',move)
  root.addEventListener('pointerup',finish)
  root.addEventListener('pointercancel',cancel)
  root.addEventListener('lostpointercapture',cancel)
  root.addEventListener('click',e=>{
    if(!e.isTrusted)return
    const el=item(e.target)
    if(!el?.dataset.pick&&!el?.dataset.place)return clear()
    if(!gesture&&(!suppress||!e.detail))activate(el)
  })
  root.addEventListener('keydown',e=>{
    if(!e.isTrusted)return
    if(e.key==='Escape'&&(selected||gesture||incoming)){
      clear()
      announce('已取消')
      e.stopPropagation()
      return
    }
    if(gesture||e.isComposing||e.key!==' '&&e.key!=='Enter')return
    const el=item(e.target)
    if(!el?.dataset.pick&&!el?.dataset.place)return
    e.preventDefault()
    if(!e.repeat)activate(el)
  })
  // Tapping a different iframe first blurs this one. Only an explicit
  // cross-section pick may survive that transition, never a physical drag.
  window.addEventListener('blur',()=>{if(gesture||!selected?.shared&&!incoming)clear()})
  document.addEventListener('visibilitychange',clear)
  function sync(invalidated=[]){
    const stale=g=>g&&(invalidated.includes(g.id)||!valid(g))
    if(stale(selected)||stale(gesture))clear()
    else mark()
  }
  sync.offer=value=>{
    if(value||incoming||selected?.shared)unselect(false)
    incoming=value
    mark()
  }
  return sync
}
