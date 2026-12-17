// Two transports can arrive in either order. Never attach a late payload to
// the next user message, even if its text and session are identical.
export function mailbox({ grace = 1100, lifetime = 30 * 60_000, clock = Date.now } = {}) {
  const records = new Map()
  const watches = new Map()
  const key = (session, id) => JSON.stringify([session, id])
  const expired = (entry) => entry.expires <= clock()
  function sweep() {
    for (const [k, entry] of records) if (!entry.resolve && expired(entry)) records.delete(k)
    for (const [k, until] of watches) if (until <= clock()) watches.delete(k)
  }
  function discard(session, id) {
    const k = key(session, id)
    records.get(k)?.resolve?.(null)
    records.set(k, { closed: true, expires: clock() + lifetime })
  }
  function put({sessionId, id, views, watch}) {
    if (watch) {
      watches.set(sessionId, clock() + lifetime)
      return true
    }
    const k = key(sessionId, id)
    const entry = records.get(k)
    if (entry?.closed) return false
    if (entry?.resolve) entry.resolve(views)
    else if (!entry) records.set(k, { views, expires: clock() + lifetime })
    return true
  }
  async function take(session, id, signal) {
    const k = key(session, id)
    const entry = records.get(k)
    if (entry?.closed || entry?.resolve) return null
    if (entry || signal.aborted || !(watches.get(session) > clock())) {
      discard(session, id)
      return entry && !expired(entry) && !signal.aborted ? entry.views : null
    }
    return new Promise(resolve => {
      const abort = () => finish(null)
      function finish(views) {
        clearTimeout(timeout)
        signal.removeEventListener('abort', abort)
        records.set(k, { closed: true, expires: clock() + lifetime })
        resolve(views)
      }
      const timeout = setTimeout(abort, grace)
      records.set(k, { resolve: finish })
      signal.addEventListener('abort', abort, { once: true })
    })
  }
  function close() {
    for (const entry of records.values()) entry.resolve?.(null)
    records.clear()
    watches.clear()
  }
  function expected(session, id) {
    const entry = records.get(key(session,id))
    return !entry?.closed && !entry?.resolve && (watches.get(session) > clock() || !!entry)
  }
  return { put, take, discard, sweep, close, expected }
}
