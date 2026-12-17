import { endpoint, size, limit } from '../shared/protocol.js'

export function current(ctx) {
  const ids = ctx.sessions.list.getSnapshot().ids.filter(id =>
    (ctx.sessions.retainInfo(id).getSnapshot().retainedBy.mainView ?? 0) > 0)
  return ids.length === 1 ? ids[0] : undefined
}

// Freeze at the local composer's transition, not at provider start. A new
// interaction while a request is queued belongs to the *following* submission.
export function observeSends(input, session, freeze, send) {
  let known = new Set(session.getSnapshot().pendingSubmissions.map(p => p.requestId))
  let phase = input.getSnapshot().phase
  let snapshot
  function observe() {
    const {pendingSubmissions, promptError} = session.getSnapshot()
    const before = known
    known = new Set(pendingSubmissions.map(p => p.requestId))
    for (const id of known) {
      if (before.has(id) || !snapshot) continue
      const packet = snapshot
      snapshot = undefined
      send(id, packet)
    }
    if (phase !== 'sending' && promptError) snapshot = undefined
  }
  const unInput = input.subscribe(() => {
    const next = input.getSnapshot().phase
    if (phase === next) return
    phase = next
    if (phase === 'sending') snapshot = freeze()
    observe()
  })
  const unSession = session.subscribe(observe)
  return () => {unInput(); unSession()}
}

export function selection() {
  const changes = new Map()
  function clear(entry) {
    changes.delete(entry)
    entry.show(null)
  }
  return {
    change(entry, value, title) {
      for (const other of changes.keys()) if (other.row !== entry.row) clear(other)
      if (!value) return clear(entry)
      const state = JSON.parse(value)
      changes.set(entry, {view: title + ' · ' + (entry.index + 1), state})
      entry.show(value)
    },
    clear,
    freeze() {
      return [...changes].filter(([entry])=>entry.visible()).map(([entry,data])=>({entry,data}))
    },
    consume(frozen) {
      for (const {entry,data} of frozen) if (changes.get(entry) === data) clear(entry)
    }
  }
}

const post = body => fetch(endpoint, {
  method: 'POST', headers: {'Content-Type':'application/json'}, keepalive: true, body
})

export function connect(ctx) {
  const inFlight = new Map()
  const watchers = new Map()
  const leave = () => {
    for (const body of inFlight.values()) navigator.sendBeacon(endpoint, new Blob([body], {type:'application/json'}))
  }
  window.addEventListener('pagehide', leave)
  function watch(sessionId) {
    const binding = ctx.sessions.binding(sessionId)
    const old = watchers.get(sessionId)
    if (old && old.binding === binding) return old
    old?.stop()
    if (!binding) return
    const input = ctx.conversation.input.for(binding.ctx).state
    const state = selection()
    let armed = 0
    const stop = observeSends(input, binding.session,
      () => current(ctx) === sessionId && armed ? state.freeze() : undefined,
      async (id, frozen) => {
        state.consume(frozen)
        const body = JSON.stringify({sessionId,id,views:frozen.map(x=>x.data)})
        try {
          if (size(body) > limit) throw Error('选择合计超过 8 KB，未附带到这条消息')
          const key = JSON.stringify([sessionId,id])
          inFlight.set(key, body)
          const res = await post(body)
          if (!res.ok || !(await res.json()).accepted) throw Error('未能及时附带到这条消息')
        } catch (error) {
          for (const {entry} of frozen) entry.fail(error.message)
        } finally {inFlight.delete(JSON.stringify([sessionId,id]))}
      })
    const watcher = {
      binding, state, stop,
      change(entry, value, title) {
        if (current(ctx) !== sessionId) return
        state.change(entry, value, title)
        // No data is sent for this handshake. Ordinary sessions never wait.
        if (value && Date.now() - armed > 60_000) {
          armed = Date.now()
          post(JSON.stringify({sessionId,watch:true})).then(res=>{
            if (!res.ok) throw Error()
          }).catch(()=>{armed = 0; entry.fail('无法连接对话，当前选择仅在本地生效')})
        }
      }
    }
    watchers.set(sessionId, watcher)
    return watcher
  }
  return {
    watch,
    prune() {
      for (const [id, watcher] of watchers) {
        if (ctx.sessions.binding(id) === watcher.binding) continue
        watcher.stop()
        watchers.delete(id)
      }
    },
    dispose() {
      window.removeEventListener('pagehide', leave)
      for (const watcher of watchers.values()) watcher.stop()
      watchers.clear()
    }
  }
}
