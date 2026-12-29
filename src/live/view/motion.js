// Compare actual boxes relative to their own container. Nested moving rows
// then inherit their parent's movement only once. No wrappers or cloned DOM.
function* items(parent) {
  for (const child of parent.children) {
    if (child.classList.contains('theme')) yield* items(child)
    else yield child
  }
}

function positions(root) {
  const result=new Map()
  for(const group of root.querySelectorAll('[data-animate]:not(.scene)')) {
    const origin=group.getBoundingClientRect()
    for(const el of items(group)) {
      // Large lists keep their normal layout and don't stall the next input.
      if(result.size>=128)return null
      const r=el.getBoundingClientRect()
      if(r.width && r.height)result.set(el,{group,x:r.left-origin.left,y:r.top-origin.top})
    }
  }
  return result
}

export function motion(root) {
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const running=new Map()
  const stop=()=>{
    for(const a of running.values())a.cancel()
    running.clear()
  }
  reduce.addEventListener('change',stop)
  let source
  return (frame,render)=>{
    // Initial paint, replay and streaming appends have no old state to animate.
    const enabled=!frame.preview && !frame.restored && frame.throughSeq>0 && source===frame.sourceRev &&
      !reduce.matches && !root.hasAttribute('data-picking')
    source=frame.sourceRev
    root.toggleAttribute('data-motion',enabled)
    const before=enabled && Element.prototype.animate && positions(root)
    render()
    let after=before?.size && positions(root)
    if(!after)return stop()
    // Both reads include the same in-flight translation. An unrelated event
    // (e.g. chart hover) must not restart a move that is already on course.
    let interrupted=false
    for(const [el,a] of running) {
      const from=before.get(el),to=after.get(el)
      if(to && from?.group===to.group && from.x===to.x && from.y===to.y)continue
      a.cancel()
      running.delete(el)
      interrupted=true
    }
    // On reversal use the old visible position and the new resting target.
    if(interrupted)after=positions(root)
    const style=getComputedStyle(root)
    const duration=parseFloat(style.getPropertyValue('--move'))
    const easing=style.getPropertyValue('--ease').trim()
    for(const [el,to] of after) {
      const from=before.get(el)
      if(from?.group!==to.group)continue
      const dx=from.x-to.x,dy=from.y-to.y
      if(Math.abs(dx)+Math.abs(dy)<.5)continue
      const a=el.animate({translate:[dx+'px '+dy+'px','0px 0px']},{duration,easing})
      running.set(el,a)
      a.onfinish=()=>{if(running.get(el)===a)running.delete(el)}
    }
  }
}
