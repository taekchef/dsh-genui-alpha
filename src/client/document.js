// These two closures run in different opaque origins. Only the static wrapper
// is a direct child of DSH. It cannot navigate, and refuses foreign senders.
function shell(src, channel) {
  const frame = document.createElement('iframe')
  frame.title = '交互内容'
  frame.sandbox = 'allow-scripts'
  frame.referrerPolicy = 'no-referrer'
  frame.style = 'border:0;width:100%;height:100%;display:block'
  frame.srcdoc = src
  document.currentScript.remove()
  addEventListener('message', e => {
    if (e.source === parent && e.data?.channel === channel && e.data.kind === 'theme') {
      frame.contentWindow.postMessage(e.data, '*')
    } else if (e.origin === 'null' && e.source === frame.contentWindow && e.data?.channel === channel) {
      parent.postMessage(e.data, '*')
    }
  })
  document.body.append(frame)
}

function runtime(channel, theme, limit) {
  const post = parent.postMessage.bind(parent)
  const emit = (kind, value) => post({channel, kind, value}, '*')
  document.currentScript.remove()
  function paint(tokens) {
    const root = document.documentElement
    root.toggleAttribute('data-dark', tokens.dark)
    document.body.classList.toggle('dark', tokens.dark)
    document.body.toggleAttribute('data-ds-dark-theme', tokens.dark)
    for (const [key, value] of Object.entries(tokens.vars)) root.style.setProperty(key, value)
  }
  paint(theme)
  addEventListener('message', e => {
    if (e.source === parent && e.data?.channel === channel && e.data.kind === 'theme') paint(e.data.value)
  })
  addEventListener('error', e => {
    if (e.message) emit('error', e.message.slice(0, 250))
  })
  addEventListener('unhandledrejection', e => emit('error', String(e.reason).slice(0, 250)))
  addEventListener('click', e => {
    if (e.target.closest?.('a[href]')) e.preventDefault()
  }, true)
  addEventListener('submit', e => e.preventDefault(), true)

  let collect, previous, touched = false, pending = false
  // Free-form edits remain inside the sandbox. Drop literal copies in a
  // model's projection, including nested fields and keys. This is an
  // accidental-disclosure guard, not a defense against arbitrary encoding.
  const freeText = new Map()
  function remember(event) {
    if (!event.isTrusted) return
    const el = event.target
    if (el.isContentEditable || el.tagName === 'TEXTAREA' ||
        (el.tagName === 'INPUT' && ['text','search','url','tel','email','password','file'].includes(el.type))) {
      freeText.set(el, (el.isContentEditable ? el.textContent : el.value).trim())
    }
  }
  addEventListener('input', remember, true)
  addEventListener('change', remember, true)
  function read() {
    const state = collect()
    if (state == null) return null
    if (typeof state !== 'object' || Array.isArray(state) || state.then) throw Error('ui.context 需要同步返回对象或 null')
    const privateStrings = [...freeText.values()].filter(Boolean)
    const copied = s => typeof s === 'string' && privateStrings.some(raw => s.includes(raw))
    const text = JSON.stringify(state, (key, value) => {
      if (value === '' || copied(key) || copied(value)) return undefined
      return value
    })
    if (!text || text === '{}') return null
    if (new TextEncoder().encode(text).length > limit) throw Error('选择过大，请只保留关键结果')
    return text
  }
  function sample() {
    pending = false
    if (!collect || !touched) return
    try {
      const next = read()
      if (previous !== next) {
        previous = next
        emit('state', next)
      }
    } catch (e) {
      previous = null
      emit('state', null)
      emit('error', String(e.message))
    }
  }
  function refresh() {
    if (!pending && touched && collect) {
      pending = true
      queueMicrotask(sample)
    }
  }
  // Local animations and static answers need no DOM snapshot observer.
  let changes
  const api = Object.freeze({
    get data() {
      const data = document.querySelector('script#data[type="application/json"]')
      return data ? JSON.parse(data.textContent) : undefined
    },
    context(fn) {
      if (fn === null) {
        changes?.disconnect()
        collect = undefined
        previous = null
        emit('state', null)
      } else if (typeof fn === 'function') {
        collect = fn
        changes ??= new MutationObserver(refresh)
        changes.observe(document.body, {childList:true, subtree:true, attributes:true, characterData:true})
        if (touched) sample()
        else previous = read()
      } else if (touched) {
        changes?.disconnect()
        collect = () => fn
        sample()
      }
    },
    refresh,
    value(el) {
      if (!el?.isConnected || !el.getClientRects().length ||
          el.matches(':disabled,[type=hidden],[type=password],[type=file]') || freeText.has(el) ||
          el.closest('[hidden],[inert],[aria-hidden=true],[aria-disabled=true]') ||
          getComputedStyle(el).visibility !== 'visible' ||
          (el.checkVisibility && !el.checkVisibility({opacityProperty: true, visibilityProperty: true}))) return
      if (el.type === 'checkbox') return el.checked
      if (el.type === 'radio' && !el.checked) return
      if (el.type === 'select-multiple') return [...el.selectedOptions].map(o => o.value)
      return el.value
    }
  })
  Object.defineProperty(window, 'ui', {value: api})
  // Only a user's actual operation can arm a view. Sample after the page's
  // handlers have run, including canvas/pointer gestures and DOM replacements.
  for (const type of ['input','change','click','pointerdown','pointerup','keydown','keyup','drop','wheel']) {
    addEventListener(type, e => {
      if (!e.isTrusted) return
      touched = true
      setTimeout(refresh, 0)
    }, true)
  }
  let height
  const measure = () => {
    const h = Math.max(1, Math.ceil(document.body.getBoundingClientRect().height))
    if (height !== h) {height = h; emit('height', h)}
  }
  addEventListener('DOMContentLoaded', () => {
    new ResizeObserver(measure).observe(document.body)
    measure()
    emit('ready', document.querySelector('h1,h2,h3,caption,legend')?.textContent?.trim().slice(0, 80))
  }, {once:true})
}

const policy = frames => `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src ${frames}; connect-src 'none'; object-src 'none'">`
const js = code => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>'
const invoke = (fn, ...args) => js(`(${fn.toString()})(${args.map(a=>JSON.stringify(a).replaceAll('<','\\u003c')).join(',')})`)

export function isolatedDocument({html, css, channel, theme, library = '', limit}) {
  const child = `<!doctype html><html lang="zh"><head><meta charset="utf-8">${policy("'none'")}<style>${css}</style></head><body>${invoke(runtime, channel, theme, limit)}${library && js(library)}${html}</body></html>`
  return `<!doctype html><meta charset="utf-8">${policy('about:')}<style>body,html{margin:0;height:100%;overflow:hidden}</style><body>${invoke(shell, child, channel)}`
}
