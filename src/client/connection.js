import { endpoint, size, limit } from '../shared/protocol.js'

export function current(ctx) {
  // The list already includes retention. Asking for a separate observer per
  // historical session keeps those observers alive for the whole page.
  const {ids,byId}=ctx.sessions.list.getSnapshot()
  let selected
  for (const id of ids) {
    const view=byId?.[id]?.retainedBy ?? ctx.sessions.retainInfo(id).getSnapshot().retainedBy
    if (!(view.mainView>0)) continue
    if (selected!==undefined) return
    selected=id
  }
  return selected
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
      // A delayed reset from another answer only revokes its own view.
      if (!value || !entry.visible()) return clear(entry)
      const state = JSON.parse(value)
      for (const other of changes.keys()) if (other.row !== entry.row) clear(other)
      changes.set(entry, {view: title + ' · ' + (entry.index + 1), state})
      entry.show(value)
      return true
    },
    clear,
    contains(entry, data) {return changes.get(entry) === data},
    discard(message) {
      for (const entry of changes.keys()) {
        clear(entry)
        entry.fail(message)
      }
    },
    freeze() {
      const frozen = []
      for (const [entry, data] of changes) {
        if (entry.visible()) frozen.push({entry, data})
        else clear(entry) // Skipped choices must not roll over to a later send.
      }
      return frozen
    },
    consume(frozen) {
      for (const {entry,data} of frozen) if (changes.get(entry) === data) clear(entry)
    }
  }
}

async function post(body) {
  const res = await fetch(endpoint, {
    method: 'POST', headers: {'Content-Type':'application/json'}, keepalive: true, body
  })
  if (!res.ok || !(await res.json()).accepted) throw Error('未能及时附带到这条消息')
}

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
    const composer = ctx.get ? ctx.get('conversation', false) : ctx.conversation
    const input = composer?.input?.for(binding.ctx)?.state
    if (!input || !binding.session) return
    const state = selection()
    let handshake
    const stop = observeSends(input, binding.session,
      () => current(ctx) === sessionId && handshake ? {frozen:state.freeze(), handshake} : undefined,
      async (id, {frozen, handshake}) => {
        // The handshake may have failed while waiting for the request ID.
        if (handshake.failed) return
        // Recheck Live visibility over its own port. The frozen values can
        // only be removed. Edits after "sending" belong to a later request.
        let valid = frozen
        if (frozen.some(x=>x.entry.recheck)) {
          const checks = await Promise.all(frozen.map(async ({entry,data})=>{
            if (!entry.recheck) return true
            try {return state.contains(entry,data) && await entry.recheck(data.state)}
            catch {return false}
          }))
          valid = frozen.filter(({entry,data},i)=>!entry.recheck ||
            checks[i] && state.contains(entry,data) && entry.visible() && current(ctx) === sessionId)
          if (handshake.failed) return
        }
        state.consume(frozen)
        const body = JSON.stringify({sessionId,id,views:valid.map(x=>x.data)})
        try {
          if (size(body) > limit) throw Error('选择合计超过 8 KB，未附带到这条消息')
          const key = JSON.stringify([sessionId,id])
          inFlight.set(key, body)
          await post(body)
        } catch (error) {
          for (const {entry} of frozen) entry.fail(error.message)
        } finally {inFlight.delete(JSON.stringify([sessionId,id]))}
      })
    const watcher = {
      binding, state, stop,
      change(entry, value, title) {
        if (current(ctx) !== sessionId) return state.clear(entry)
        if (!state.change(entry, value, title)) return
        entry.fail('')
        // No data is sent for this handshake. Ordinary sessions never wait.
        const now = Date.now()
        if (!handshake || now - handshake.started > 60_000) {
          const attempt = {started:now, failed:false}
          handshake = attempt
          post(JSON.stringify({sessionId,watch:true})).catch(()=>{
            if (handshake !== attempt) return
            attempt.failed = true
            handshake = undefined
            state.discard('无法连接对话，当前选择仅在本地生效')
          })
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
