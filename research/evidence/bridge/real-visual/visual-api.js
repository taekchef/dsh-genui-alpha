// Runs inside GenUI's innermost sandbox. Shares only data declared by the visual.
(() => {
  let read, previous
  const encode = value => {
    if (value !== null && (!value || typeof value !== 'object' || Array.isArray(value)))
      throw new TypeError('ui.context expects a JSON object or null')
    return JSON.stringify(value)
  }
  function post(text) {
    previous = text
    parent.postMessage({ bridge:'dsh-genui:visual', type:'context', value:JSON.parse(text) }, '*')
  }
  function context(value) {
    if (typeof value === 'function') {
      read = value
      if (previous === undefined) previous = encode(read())
      return
    }
    post(encode(value))
  }
  Object.defineProperty(window, 'ui', { value: Object.freeze({ context }) })
  // Registered getters run after ordinary control handlers. For custom timelines,
  // asynchronous commits or stopped propagation, publish at the semantic commit.
  function check(event) {
    if (!read || !event.isTrusted) return
    const text = encode(read())
    if (text !== previous) post(text)
  }
  addEventListener('DOMContentLoaded', () => {
    for (const name of ['input','change','click','pointerup','keyup']) addEventListener(name,check)
  })
})()
