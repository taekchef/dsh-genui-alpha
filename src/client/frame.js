import { isolatedDocument } from './document.js'
import { limit } from '../shared/protocol.js'
import { liveTheme } from './live-theme.js'
import css from './theme.css'

export function hostTheme(element) {
  const {dark,vars,colors}=liveTheme(element)
  const data={}
  for (const key of ['font','size','weight','leading']) data['--host-'+key]=vars[key]??''
  for (const key of ['paper','ink','muted','line']) data['--host-'+key]=colors[key]??''
  return {dark, vars:data}
}

let charts
async function library() {
  const res = await fetch('api/genui/echarts.js')
  if (!res.ok) throw Error('本地图形库加载失败')
  return res.text()
}

export function mountFrame(parent, html, onState, onError, loadCharts = library) {
  const frame = document.createElement('iframe')
  frame.title = '交互视图'
  frame.sandbox = 'allow-scripts'
  frame.referrerPolicy = 'no-referrer'
  frame.style.cssText = 'display:block;width:100%;height:60px;border:0;background:transparent'
  const channel = crypto.randomUUID()
  let active = true
  let timeout
  function message(e) {
    if (e.source !== frame.contentWindow || e.origin !== 'null' || e.data?.channel !== channel) return
    const {kind, value} = e.data
    if (kind === 'ready') {
      clearTimeout(timeout)
      if (value) frame.title = value
    }
    if (kind === 'height' && Number.isFinite(value)) frame.style.height = Math.min(4096, Math.max(1,value)) + 'px'
    if (kind === 'state') onState(value, frame.title)
    if (kind === 'error') onError(value)
  }
  window.addEventListener('message', message)
  parent.append(frame)
  async function start() {
    const lib = /\becharts\s*\./.test(html) ? await (charts ??= loadCharts().catch(error => { charts = null; throw error })) : ''
    if (!active) return
    frame.srcdoc = isolatedDocument({html, css, library:lib, channel, theme:hostTheme(parent), limit})
    timeout = setTimeout(()=>onError('视图未响应，可查看源码或重新运行'), 10000)
  }
  start().catch(e=>{if (active) onError(e.message)})
  return {
    frame,
    theme() {frame.contentWindow?.postMessage({channel, kind:'theme', value:hostTheme(parent)}, '*')},
    dispose() {
      active = false
      clearTimeout(timeout)
      window.removeEventListener('message', message)
      frame.remove()
    }
  }
}
