// Native buttons synthesize their own click for Enter/Space. SVG elements
// need keyboard activation in the renderer. Neither exposes the DOM to JS.
export function activateSvg(e,press) {
  if(e.isComposing || (e.key!=='Enter' && e.key!==' '))return
  e.preventDefault()
  e.stopPropagation()
  if(!e.repeat)press()
}

export function inspectItem(a,svg=false) {
  if(!a)return {}
  return {
    onPointerEnter:e=>{if(e.pointerType!=='touch')a.point(a.item)},
    onPointerLeave:a.leave,
    onFocus:()=>a.point(a.item),
    onBlur:a.leave,
    onClick:e=>{e.stopPropagation();a.toggle(a.item)},
    onKeyDown:e=>{
      if(e.key==='Escape'){e.stopPropagation();a.clear()}
      else if(svg)activateSvg(e,()=>a.toggle(a.item))
    }
  }
}
