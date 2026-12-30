// A scheduling hint, never authorization to render. Only the existing
// Markdown + DOM agreement check in the client can admit a Live view.
function insideLive() {
  let index, marker, tail=''
  return chunk=>{
    if (index!==chunk.index || chunk.type!=='text-delta') {
      marker=undefined
      tail=''
      index=chunk.index
    }
    if (chunk.type!=='text-delta' || !chunk.text) return false
    const lines=(tail+chunk.text).split(/[\r\n]/)
    // We only need a short fence line. Never retain long source lines.
    tail=lines.pop()
    if (tail.length>96) tail='!'
    const previous=marker
    for (const line of lines) {
      if (!marker) marker=/^ {0,3}(`{3,}|~{3,})[ \t]*(?:genui|dsh-live)[ \t]+v1[ \t]*$/.exec(line)?.[1]
      else if (line.trim().startsWith(marker) && /^ {0,3}(`+|~+)[ \t]*$/.test(line)) marker=undefined
    }
    return !!previous && !!marker
  }
}

// Opt-in only. DSH persists the boundaries and arrival times it observes
// here. A cancelled turn may omit the last unflushed group. Do not batch
// tool calls, reasoning, metadata, other blocks, or auxiliary requests.
export async function* batchLive(stream) {
  const it=stream[Symbol.asyncIterator]()
  const inside=insideLive()
  const tick=Symbol()
  let next, pending, delay, timer, done=false
  function flush() {
    clearTimeout(timer)
    const chunk=pending
    pending=undefined
    return chunk
  }
  try {
    while (!done) {
      next ??=it.next()
      const step=await (pending ? Promise.race([next,delay]) : next)
      if (step===tick) {
        yield flush()
        continue // Keep the outstanding read, even if the provider pauses.
      }
      next=undefined
      done=step.done
      if (done) break
      const c=step.value
      if (!inside(c) || Object.keys(c).length!==3) {
        if (pending) yield flush()
        yield c
        continue
      }
      if (pending) pending.text+=c.text
      else {
        pending={...c}
        delay=new Promise(resolve=>{timer=setTimeout(resolve,16,tick)})
      }
      if (pending.text.length>=2048) yield flush()
    }
    if (pending) yield flush()
  } catch (error) {
    if (pending) yield flush()
    throw error
  } finally {
    clearTimeout(timer)
    if (!done) await it.return?.()
  }
}
