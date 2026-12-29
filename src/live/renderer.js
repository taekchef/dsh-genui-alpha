// The only script inside the opaque frame. Never interpolate guest content
// into its source or HTML. A dedicated port belongs to one mounted document.
import { css, mount } from './view/index.jsx'
import { previews } from './view/preview.js'
import { palette } from '../shared/live-palette.js'

const channel = document.documentElement.dataset.channel
const root = document.getElementById('root')
const style = document.createElement('style')
style.textContent = css
document.head.append(style)
function applyTheme({dark,vars,colors}) {
  const page=document.documentElement
  const scheme=dark?'dark':'light'
  page.dataset.theme=scheme
  page.style.colorScheme=scheme
  for(const key of ['font','size','weight','leading'])
    page.style.setProperty('--host-'+key,vars?.[key]??'')
  for(const mode of ['light','dark']) for(const key of Object.keys(palette))
    page.style.setProperty('--host-'+mode+'-'+key,mode===scheme ? colors?.[key]??'' : '')
}
function attach(e) {
  if (e.source !== parent || e.data !== channel || e.ports.length !== 1) return
  removeEventListener('message',attach)
  const port = e.ports[0]
  const send = data => port.postMessage(data)
  let seq = 0, revision = 0, height = 0
  const preview=previews(send,frame=>paint(frame))
  const paint = mount(root, input=>{
    if(!preview.accept(input))return
    send({type:'event',event:{...input,seq:++seq},frameRev:revision})
    return seq
  },preview.update,target=>{
    if(!target||!preview.active)send({type:'pick',target,frameRev:revision,seq})
  })
  const fault = ()=>send({type:'fault'})
  addEventListener('error',e=>{
    if (!e.error && /^ResizeObserver loop/.test(e.message)) return
    fault()
  })
  addEventListener('unhandledrejection',fault)
  const controls = () => [...root.querySelectorAll('[data-live-id]')].filter(el=>{
    const control = el.matches('button') ? el : el.querySelector('input[type=range]')
    return control && !control.disabled && control.getClientRects().length &&
      !control.closest('[inert],[hidden],[aria-disabled=true],[aria-hidden=true]') &&
      (control.checkVisibility ? control.checkVisibility({opacityProperty:true,visibilityProperty:true}) :
        getComputedStyle(control).visibility === 'visible')
  })
  function report(type, request) {
    send({type,request,seq,frameRev:revision,px:height,eligible:controls().map(el=>el.dataset.liveId)})
  }
  // Final native edits only. Guest callbacks have no access to the DOM, this
  // channel, the event's trusted flag or the decision to attach a value.
  const toggles = new WeakMap()
  root.addEventListener('click',e=>{
    const button = e.target.closest('button[role=switch]')
    if (button) toggles.set(e,button.getAttribute('aria-checked') !== 'true')
  },true)
  function commit(e) {
    if (!e.isTrusted || preview.active) return
    const el = e.target.closest('[data-live-id]')
    if (!el || !controls().includes(el)) return
    const range = e.type === 'change' && (e.target.matches('input[type=range]') ||
      e.target.matches('.slider .exact input[type=number]:enabled:valid'))
    if (!range && !(e.type === 'click' && el.matches('button[role=switch]'))) return
    const value = range ? e.target.valueAsNumber : toggles.get(e)
    send({type:'commit',target:el.dataset.liveId,seq,value})
  }
  root.addEventListener('change',commit)
  root.addEventListener('click',commit)
  const measure = () => Math.ceil(root.getBoundingClientRect().height)
  new ResizeObserver(()=>{
    const px = measure()
    if (px !== height) send({type:'height',px:height=px})
  }).observe(root)
  port.onmessage = ({data:m})=>{
    try {
      if (m.type === 'theme') {
        applyTheme(m)
      } else if (m.type==='preview') preview.result(m)
      else if (m.type==='offer') paint.offer(m.offer)
      else if (m.type === 'paint' && m.frame.frameRev > revision) {
        revision = m.frame.frameRev
        seq = Math.max(seq,m.frame.throughSeq,m.seq??0)
        preview.show(m.frame)
        // One delivery for the new height and the corresponding receipt.
        height=measure()
        report('painted')
      } else if (m.type === 'check') report('checked',m.request)
    } catch {fault()}
  }
  send({type:'ready'})
}
addEventListener('message',attach)
parent.postMessage(channel,'*')
