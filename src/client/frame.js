import { isolatedDocument } from './document.js'
import { limit } from '../shared/protocol.js'
import css from './theme.css'

export function hostTheme(element) {
  const style = getComputedStyle(element)
  const token = name => style.getPropertyValue('--dsw-alias-' + name).trim()
  const dark = !!element.closest('[data-ds-dark-theme],.dark,[data-theme="dark"]') ||
    style.colorScheme === 'dark' ||
    (!element.closest('[data-theme=light],[data-ds-light-theme]') && style.colorScheme === 'normal' && matchMedia('(prefers-color-scheme: dark)').matches)
  const vars = {'--host-font':style.fontFamily}
  for (const [key, name] of Object.entries({paper:'bg-base', ink:'label-primary', line:'border-l2'})) {
    const value = token(name)
    if (value && CSS.supports('color', value) && !value.includes('var(')) vars['--'+key] = value
  }
  return {dark, vars}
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
