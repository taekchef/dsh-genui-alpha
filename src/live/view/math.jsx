import {h} from 'preact'
import {useLayoutEffect,useRef} from 'preact/hooks'
import temml from 'temml'

// Temml builds native MathML. Keep every formula local and independent.
// Invalid input is readable as text without invalidating the surrounding UI.
export function Formula({children,display}) {
  const ref=useRef()
  const text=children.join('')
  useLayoutEffect(()=>{
    const host=ref.current
    host.textContent=text
    if (!text || text.length>2048) return
    const box=document.createElement('span')
    try {
      temml.render(text,box,{displayMode:display,trust:false,throwOnError:true,
        maxExpand:128,maxSize:[12,160],macros:{}})
      if (box.querySelector('math') && [...box.querySelectorAll('*')].every(
        el=>el.namespaceURI==='http://www.w3.org/1998/Math/MathML' && !el.hasAttribute('href')
      )) host.replaceChildren(...box.childNodes)
    } catch { /* Keep the source. */ }
  },[text,display])
  return <span class={display?'formula block-math':'formula'} ref={ref}/>
}
