import {useLayoutEffect} from 'preact/hooks'

// A size change inside the frame can also resize the iframe in the host.
// Defer the resulting writes to avoid changing geometry during RO delivery.
export function useMeasure(ref,read,deps=[]){
  useLayoutEffect(()=>{
    const el=ref.current
    if(!el||!read)return
    let raf
    const update=()=>read(el)
    update()
    const observer=new ResizeObserver(()=>{
      cancelAnimationFrame(raf)
      raf=requestAnimationFrame(update)
    })
    observer.observe(el)
    return ()=>{observer.disconnect();cancelAnimationFrame(raf)}
  },deps)
}
